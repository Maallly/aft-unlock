export declare class AtfError extends Error {
    constructor(message: string, options?: ErrorOptions);
}
/** A challenge was served but couldn't be cleared. */
export declare class AtfChallengeError extends AtfError {
}
/** Server kept answering 503 (DDoS protection / maintenance). */
export declare class AtfUnavailableError extends AtfError {
}
/** Challenge cleared, but the request still came back 401/403. */
export declare class AtfBlockedError extends AtfError {
    readonly status: number;
    constructor(message: string, status: number);
}
