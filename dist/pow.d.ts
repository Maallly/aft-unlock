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
/** Synchronous SHA-1. WebCrypto's digest is async, far too slow to await once per nonce. */
export declare function sha1(input: string): string;
export declare function solvePow({ seed, prefix }: PowParams, options?: PowOptions): PowSolution;
export declare function readPowParams(html: string): PowParams;
export declare function readChallengeIds(html: string): {
    challenge_id: string;
    challenge_generated: string;
    challenge_cookie_expires: string;
};
export declare function isChallengePage(html: string): boolean;
