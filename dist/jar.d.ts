export interface Cookie {
    name: string;
    value: string;
    domain: string;
    path: string;
    secure: boolean;
    /** Unix seconds; 0 = session cookie. */
    expires: number;
}
export interface CookieJarOptions {
    /** Fallback domain when Set-Cookie omits one. */
    defaultDomain?: string;
}
/** RFC-6265-ish jar with Netscape round-tripping for curl / gallery-dl / yt-dlp. */
export declare class CookieJar {
    #private;
    constructor(options?: CookieJarOptions);
    get size(): number;
    absorb(res: Response, url: URL): void;
    header(url: URL): string;
    has(url: URL): boolean;
    /** Drops expired entries and returns the live ones. */
    entries(): Cookie[];
    /** Soonest expiry in epoch seconds, or null if nothing expires. */
    expiresAt(): number | null;
    clear(): void;
    toNetscape(): string;
    static fromNetscape(text: string): CookieJar;
}
