import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { AtfBlockedError, AtfChallengeError, AtfError, AtfUnavailableError } from "./errors.js";
import { CookieJar } from "./jar.js";
import { isChallengePage, readChallengeIds, readPowParams, solvePow } from "./pow.js";

export const DEFAULT_BASE_URL = "https://booru.allthefallen.moe";
export const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export type AtfEvent =
  | { type: "challenge"; attempt: number }
  | { type: "solved"; nonce: number; hash: string; ms: number }
  | { type: "unlocked" }
  | { type: "retry"; status: number; attempt: number };

export interface AtfSessionOptions {
  baseUrl?: string;
  userAgent?: string;
  apiKey?: string;
  userId?: string;
  jar?: CookieJar;
  /** Seed the jar from a Netscape file. */
  cookieFile?: string;
  /** Rewrite this file after each successful unlock. */
  persistTo?: string;
  /** Wait the page's 5s countdown before submitting; the server answers 401 without it. Default true. */
  waitForDelay?: boolean;
  unavailableRetries?: number;
  maxUnlocksPerRequest?: number;
  maxPowIterations?: number;
  onEvent?: (event: AtfEvent) => void;
}

export class AtfSession {
  readonly baseUrl: string;
  readonly userAgent: string;
  readonly jar: CookieJar;

  #apiKey: string | undefined;
  #userId: string | undefined;
  #persistTo: string | undefined;
  #onEvent: ((event: AtfEvent) => void) | undefined;
  #waitForDelay: boolean;
  #unavailableRetries: number;
  #maxUnlocksPerRequest: number;
  #maxPowIterations: number;
  #lastUnlock: number | null = null;
  #unlocks = 0;
  #inflight: Promise<void> | null = null;

  constructor(options: AtfSessionOptions = {}) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
    this.jar = options.jar ?? new CookieJar({ defaultDomain: new URL(this.baseUrl).hostname });
    this.#apiKey = options.apiKey;
    this.#userId = options.userId;
    this.#persistTo = options.persistTo;
    this.#onEvent = options.onEvent;
    this.#waitForDelay = options.waitForDelay ?? true;
    this.#unavailableRetries = options.unavailableRetries ?? 4;
    this.#maxUnlocksPerRequest = options.maxUnlocksPerRequest ?? 1;
    this.#maxPowIterations = options.maxPowIterations ?? 50_000_000;
  }

  /** Constructs a session, reusing an existing jar file when present. */
  static async open(options: AtfSessionOptions & { cookieFile: string }): Promise<AtfSession> {
    let text = "";
    try {
      text = await readFile(options.cookieFile, "utf8");
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    }
    return new AtfSession(text ? { ...options, jar: CookieJar.fromNetscape(text) } : options);
  }

  get verified(): boolean {
    return this.#lastUnlock !== null && this.jar.has(new URL(this.baseUrl));
  }

  get unlockCount(): number {
    return this.#unlocks;
  }

  async saveCookies(file = this.#persistTo): Promise<void> {
    if (!file) throw new AtfError("no cookie file configured");
    await writeFile(file, this.jar.toNetscape(), "utf8");
  }

  /** Solve a challenge now. Concurrent calls share one attempt. */
  async unlock(signal?: AbortSignal): Promise<void> {
    this.#inflight ??= this.#doUnlock(signal).finally(() => {
      this.#inflight = null;
    });
    return this.#inflight;
  }

  async #doUnlock(signal?: AbortSignal): Promise<void> {
    const page = await this.#fetch("/profile", {}, signal);
    const html = await page.text();
    if (!isChallengePage(html)) {
      this.#lastUnlock = Date.now();
      return;
    }

    const ids = readChallengeIds(html);
    const started = Date.now();
    const { nonce, hash } = solvePow(readPowParams(html), {
      ...(signal ? { signal } : {}),
      maxIterations: this.#maxPowIterations,
    });
    this.#onEvent?.({ type: "solved", nonce, hash, ms: Date.now() - started });

    if (this.#waitForDelay) await sleep(5000, undefined, signal ? { signal } : {});

    const res = await this.#fetch(
      "/",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-requested-with": "XMLHttpRequest",
          "x-verification-challenge": "1",
          origin: this.baseUrl,
          referer: `${this.baseUrl}/profile`,
        },
        body: JSON.stringify({ ...ids, pow_nonce: String(nonce), pow_hash: hash }),
      },
      signal,
    );

    if (!res.ok) {
      throw new AtfChallengeError(`challenge rejected with ${res.status}: ${(await res.text()).slice(0, 200)}`);
    }

    this.#lastUnlock = Date.now();
    this.#unlocks++;
    this.#onEvent?.({ type: "unlocked" });
    if (this.#persistTo) await this.saveCookies(this.#persistTo);
  }

  async #fetch(path: string, init: RequestInit, signal?: AbortSignal): Promise<Response> {
    const url = new URL(path, `${this.baseUrl}/`);
    let method = init.method ?? "GET";
    let body = init.body;

    for (let hop = 0; hop < 6; hop++) {
      const headers = new Headers(init.headers);
      headers.set("user-agent", this.userAgent);
      const cookie = this.jar.header(url);
      if (cookie) headers.set("cookie", cookie);

      const res = await fetch(url, {
        ...init,
        method,
        body: body ?? null,
        headers,
        redirect: "manual",
        ...(signal ? { signal } : {}),
      });
      this.jar.absorb(res, url);

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location) return res;
        if (method === "POST" && [301, 302, 303].includes(res.status)) {
          method = "GET";
          body = undefined;
        }
        url.href = new URL(location, url).href;
        continue;
      }
      return res;
    }
    throw new AtfError("too many redirects");
  }

  /**
   * Fetch, auto-solve any challenge that appears, retry. HTML bodies are
   * buffered so the caller can still read them; binary responses stream.
   */
  async request(path: string, init: RequestInit = {}, signal?: AbortSignal): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      let res = await this.#fetch(path, init, signal);

      for (let i = 0; res.status === 503 && i < this.#unavailableRetries; i++) {
        this.#onEvent?.({ type: "retry", status: 503, attempt: i + 1 });
        await sleep(2000 * (i + 1), undefined, signal ? { signal } : {});
        res = await this.#fetch(path, init, signal);
      }
      if (res.status === 503) throw new AtfUnavailableError("server unavailable after retries");

      if (!(res.headers.get("content-type") ?? "").includes("text/html")) return res;

      const html = await res.text();
      const rebuilt = new Response(html, {
        status: res.status,
        statusText: res.statusText,
        headers: res.headers,
      });
      if (!isChallengePage(html)) return rebuilt;
      if (attempt >= this.#maxUnlocksPerRequest) throw new AtfChallengeError("challenge persisted after unlock");

      this.#onEvent?.({ type: "challenge", attempt: attempt + 1 });
      await this.unlock(signal);
    }
  }

  get(path: string, signal?: AbortSignal): Promise<Response> {
    return this.request(path, { method: "GET" }, signal);
  }

  async json<T>(path: string, signal?: AbortSignal): Promise<T> {
    const res = await this.get(path, signal);
    if (res.status === 401 || res.status === 403) throw new AtfBlockedError(`HTTP ${res.status}`, res.status);
    if (!res.ok) throw new AtfError(`HTTP ${res.status}`);
    return (await res.json()) as T;
  }

  #auth(): Record<string, string> {
    return {
      ...(this.#apiKey ? { api_key: this.#apiKey } : {}),
      ...(this.#userId ? { user_id: this.#userId } : {}),
    };
  }

  searchPosts(tags: string | string[], options: { limit?: number; page?: number } = {}) {
    const query = new URLSearchParams({
      tags: Array.isArray(tags) ? tags.join(" ") : tags,
      limit: String(options.limit ?? 100),
      page: String(options.page ?? 1),
      ...this.#auth(),
    });
    return this.json<Array<{ id: number; file_url?: string; tag_string: string }>>(`/posts.json?${query}`);
  }

  getPost(id: number) {
    const query = new URLSearchParams(this.#auth());
    return this.json<{ id: number; file_url?: string; tag_string: string }>(`/posts/${id}.json?${query}`);
  }
}

export function withSession<T>(fn: (session: AtfSession) => Promise<T>, options: AtfSessionOptions = {}): Promise<T> {
  return fn(new AtfSession(options));
}
