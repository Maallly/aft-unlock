/** RFC-6265-ish jar with Netscape round-tripping for curl / gallery-dl / yt-dlp. */
export class CookieJar {
    #store = new Map();
    #defaultDomain;
    constructor(options = {}) {
        this.#defaultDomain = options.defaultDomain;
    }
    get size() {
        return this.#store.size;
    }
    #id(c) {
        return `${c.domain}\u0000${c.path}\u0000${c.name}`;
    }
    absorb(res, url) {
        const lines = res.headers.getSetCookie?.() ??
            (res.headers.get("set-cookie") ? [res.headers.get("set-cookie")] : []);
        for (const line of lines)
            this.#parse(line, url);
    }
    #parse(line, url) {
        const [pair = "", ...attrs] = line.split(";");
        const eq = pair.indexOf("=");
        if (eq < 1)
            return;
        const cookie = {
            name: pair.slice(0, eq).trim(),
            value: pair.slice(eq + 1).trim(),
            domain: this.#defaultDomain ?? url.hostname,
            path: "/",
            secure: url.protocol === "https:",
            expires: 0,
        };
        for (const attr of attrs) {
            const [k = "", v = ""] = attr.split("=");
            switch (k.trim().toLowerCase()) {
                case "domain":
                    cookie.domain = v.trim().replace(/^\./, "");
                    break;
                case "path":
                    cookie.path = v.trim() || "/";
                    break;
                case "secure":
                    cookie.secure = true;
                    break;
                case "expires": {
                    const t = Date.parse(v);
                    if (!Number.isNaN(t))
                        cookie.expires = Math.floor(t / 1000);
                    break;
                }
                case "max-age": {
                    const n = Number(v);
                    if (Number.isFinite(n))
                        cookie.expires = Math.floor(Date.now() / 1000 + n);
                    break;
                }
            }
        }
        const id = this.#id(cookie);
        if (cookie.expires && cookie.expires < Date.now() / 1000)
            this.#store.delete(id);
        else
            this.#store.set(id, cookie);
    }
    header(url) {
        const now = Date.now() / 1000;
        return [...this.#store.values()]
            .filter((c) => {
            if (c.expires && c.expires < now)
                return false;
            if (c.secure && url.protocol !== "https:")
                return false;
            return url.hostname === c.domain || url.hostname.endsWith(`.${c.domain}`);
        })
            .map((c) => `${c.name}=${c.value}`)
            .join("; ");
    }
    has(url) {
        return this.header(url).length > 0;
    }
    /** Drops expired entries and returns the live ones. */
    entries() {
        const now = Date.now() / 1000;
        for (const [id, c] of this.#store)
            if (c.expires && c.expires < now)
                this.#store.delete(id);
        return [...this.#store.values()];
    }
    /** Soonest expiry in epoch seconds, or null if nothing expires. */
    expiresAt() {
        const times = this.entries()
            .map((c) => c.expires)
            .filter((t) => t > 0);
        return times.length ? Math.min(...times) : null;
    }
    clear() {
        this.#store.clear();
    }
    toNetscape() {
        const lines = ["# Netscape HTTP Cookie File"];
        for (const c of this.entries()) {
            lines.push([
                c.domain,
                c.domain.includes(".") ? "TRUE" : "FALSE",
                c.path,
                c.secure ? "TRUE" : "FALSE",
                String(c.expires),
                c.name,
                c.value,
            ].join("\t"));
        }
        return `${lines.join("\n")}\n`;
    }
    static fromNetscape(text) {
        const jar = new CookieJar();
        for (const raw of text.split("\n")) {
            const line = raw.replace(/\r$/, "");
            if (!line || (line.startsWith("#") && !line.startsWith("#HttpOnly_")))
                continue;
            const fields = line.replace(/^#HttpOnly_/, "").split("\t");
            if (fields.length < 7)
                continue;
            const [domain = "", , path = "/", secure, expires, name = "", value = ""] = fields;
            jar.#store.set(jar.#id({ domain, path, name }), {
                domain: domain.replace(/^\./, ""),
                path,
                secure: secure === "TRUE",
                expires: Number(expires) || 0,
                name,
                value,
            });
        }
        return jar;
    }
}
//# sourceMappingURL=jar.js.map