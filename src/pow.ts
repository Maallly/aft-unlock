import { createHash } from "node:crypto";
import { AtfChallengeError } from "./errors.js";

export interface PowParams {
  seed: string;
  prefix: string;
}

export interface PowSolution {
  nonce: number;
  hash: string;
}

export interface PowOptions {
  start?: number;
  signal?: AbortSignal;
  maxIterations?: number;
}

export function solvePow({ seed, prefix }: PowParams, options: PowOptions = {}): PowSolution {
  const { start = 0, signal, maxIterations = 50_000_000 } = options;
  for (let nonce = start; nonce < start + maxIterations; nonce++) {
    if (signal?.aborted) throw new AtfChallengeError("PoW aborted");
    const hash = createHash("sha1").update(`${seed}:${nonce}`).digest("hex");
    if (hash.startsWith(prefix)) return { nonce, hash };
  }
  throw new AtfChallengeError(`no solution within ${maxIterations} hashes`);
}

const attr = (html: string, key: string): string => {
  const m = new RegExp(`\\b${key}\\s*=\\s*"([^"]*)"`).exec(html);
  if (!m?.[1]) throw new AtfChallengeError(`challenge page is missing "${key}"`);
  return m[1];
};

export function readPowParams(html: string): PowParams {
  const bits = Number(/powPrefix\s*=\s*"0"\.repeat\((\d+)\)/.exec(html)?.[1] ?? 5);
  return { seed: attr(html, "powSeed"), prefix: "0".repeat(bits) };
}

export function readChallengeIds(html: string) {
  return {
    challenge_id: attr(html, "challenge_id"),
    challenge_generated: attr(html, "challenge_generated"),
    challenge_cookie_expires: attr(html, "challenge_cookie_expires"),
  };
}

export function isChallengePage(html: string): boolean {
  return html.includes("challenge_id") && html.includes("powSeed");
}
