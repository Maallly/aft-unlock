import { CookieJar } from "./jar.js";
export declare const DEFAULT_BASE_URL = "https://booru.allthefallen.moe";
export declare const DEFAULT_USER_AGENT: string;
export type AtfEvent = {
    type: "challenge";
    attempt: number;
} | {
    type: "solved";
    nonce: number;
    hash: string;
    ms: number;
} | {
    type: "unlocked";
} | {
    type: "retry";
    status: number;
    attempt: number;
};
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
export declare class AtfSession {
    #private;
    readonly baseUrl: string;
    readonly userAgent: string;
    readonly jar: CookieJar;
    constructor(options?: AtfSessionOptions);
    /** Constructs a session, reusing an existing jar file when present. */
    static open(options: AtfSessionOptions & {
        cookieFile: string;
    }): Promise<AtfSession>;
    get verified(): boolean;
    get unlockCount(): number;
    saveCookies(file?: string | undefined): Promise<void>;
    /** Solve a challenge now. Concurrent calls share one attempt. */
    unlock(signal?: AbortSignal): Promise<void>;
    /**
     * Fetch, auto-solve any challenge that appears, retry. HTML bodies are
     * buffered so the caller can still read them; binary responses stream.
     */
    request(path: string, init?: RequestInit, signal?: AbortSignal): Promise<Response>;
    get(path: string, signal?: AbortSignal): Promise<Response>;
    json<T>(path: string, signal?: AbortSignal): Promise<T>;
    searchPosts(tags: string | string[], options?: {
        limit?: number;
        page?: number;
    }): Promise<{
        id: number;
        file_url?: string;
        tag_string: string;
    }[]>;
    getPost(id: number): Promise<{
        id: number;
        file_url?: string;
        tag_string: string;
    }>;
}
export declare function withSession<T>(fn: (session: AtfSession) => Promise<T>, options?: AtfSessionOptions): Promise<T>;
