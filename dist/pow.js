import { AtfChallengeError } from "./errors.js";
const utf8 = new TextEncoder();
// Scratch buffers are reused: allocating per hash blows the CPU limit on edge runtimes.
const bytes = new Uint8Array(1024);
const view = new DataView(bytes.buffer);
const w = new Int32Array(80);
const h = new Int32Array(5);
/** Fills `h` with the SHA-1 of the first `length` bytes of `bytes`. */
function compress(length) {
    const end = (((length + 8) >> 6) + 1) * 64;
    bytes.fill(0, length, end);
    bytes[length] = 0x80;
    view.setUint32(end - 4, length * 8);
    h[0] = 0x67452301;
    h[1] = 0xefcdab89;
    h[2] = 0x98badcfe;
    h[3] = 0x10325476;
    h[4] = 0xc3d2e1f0;
    for (let block = 0; block < end; block += 64) {
        for (let t = 0; t < 16; t++)
            w[t] = view.getInt32(block + t * 4);
        for (let t = 16; t < 80; t++) {
            const x = w[t - 3] ^ w[t - 8] ^ w[t - 14] ^ w[t - 16];
            w[t] = (x << 1) | (x >>> 31);
        }
        let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4];
        let t = 0;
        for (; t < 20; t++) {
            const next = (((a << 5) | (a >>> 27)) + ((b & c) | (~b & d)) + 0x5a827999 + e + w[t]) | 0;
            e = d;
            d = c;
            c = (b << 30) | (b >>> 2);
            b = a;
            a = next;
        }
        for (; t < 40; t++) {
            const next = (((a << 5) | (a >>> 27)) + (b ^ c ^ d) + 0x6ed9eba1 + e + w[t]) | 0;
            e = d;
            d = c;
            c = (b << 30) | (b >>> 2);
            b = a;
            a = next;
        }
        for (; t < 60; t++) {
            const next = (((a << 5) | (a >>> 27)) + ((b & c) | (b & d) | (c & d)) + 0x8f1bbcdc + e + w[t]) | 0;
            e = d;
            d = c;
            c = (b << 30) | (b >>> 2);
            b = a;
            a = next;
        }
        for (; t < 80; t++) {
            const next = (((a << 5) | (a >>> 27)) + (b ^ c ^ d) + 0xca62c1d6 + e + w[t]) | 0;
            e = d;
            d = c;
            c = (b << 30) | (b >>> 2);
            b = a;
            a = next;
        }
        h[0] = (h[0] + a) | 0;
        h[1] = (h[1] + b) | 0;
        h[2] = (h[2] + c) | 0;
        h[3] = (h[3] + d) | 0;
        h[4] = (h[4] + e) | 0;
    }
}
const hex = () => Array.from(h, (v) => (v >>> 0).toString(16).padStart(8, "0")).join("");
/** Synchronous SHA-1. WebCrypto's digest is async, far too slow to await once per nonce. */
export function sha1(input) {
    compress(utf8.encodeInto(input, bytes).written);
    return hex();
}
export function solvePow({ seed, prefix }, options = {}) {
    const { start = 0, signal, maxIterations = 50_000_000 } = options;
    // bytes[0..head) keeps "seed:" and only the nonce digits are rewritten
    const head = utf8.encodeInto(`${seed}:`, bytes).written;
    for (let nonce = start; nonce < start + maxIterations; nonce++) {
        if (signal?.aborted)
            throw new AtfChallengeError("PoW aborted");
        const digits = String(nonce);
        for (let i = 0; i < digits.length; i++)
            bytes[head + i] = digits.charCodeAt(i);
        compress(head + digits.length);
        // cheap reject on the first word before building the hex string
        if (prefix && h[0] >>> (32 - Math.min(prefix.length, 8) * 4) !== 0)
            continue;
        const hash = hex();
        if (hash.startsWith(prefix))
            return { nonce, hash };
    }
    throw new AtfChallengeError(`no solution within ${maxIterations} hashes`);
}
const attr = (html, key) => {
    const m = new RegExp(`\\b${key}\\s*=\\s*"([^"]*)"`).exec(html);
    if (!m?.[1])
        throw new AtfChallengeError(`challenge page is missing "${key}"`);
    return m[1];
};
export function readPowParams(html) {
    const bits = Number(/powPrefix\s*=\s*"0"\.repeat\((\d+)\)/.exec(html)?.[1] ?? 5);
    return { seed: attr(html, "powSeed"), prefix: "0".repeat(bits) };
}
export function readChallengeIds(html) {
    return {
        challenge_id: attr(html, "challenge_id"),
        challenge_generated: attr(html, "challenge_generated"),
        challenge_cookie_expires: attr(html, "challenge_cookie_expires"),
    };
}
export function isChallengePage(html) {
    return html.includes("challenge_id") && html.includes("powSeed");
}
//# sourceMappingURL=pow.js.map