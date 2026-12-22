export class AtfError extends Error {
    constructor(message, options) {
        super(message, options);
        this.name = new.target.name;
    }
}
/** A challenge was served but couldn't be cleared. */
export class AtfChallengeError extends AtfError {
}
/** Server kept answering 503 (DDoS protection / maintenance). */
export class AtfUnavailableError extends AtfError {
}
/** Challenge cleared, but the request still came back 401/403. */
export class AtfBlockedError extends AtfError {
    status;
    constructor(message, status) {
        super(message);
        this.status = status;
    }
}
//# sourceMappingURL=errors.js.map