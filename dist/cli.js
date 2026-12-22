#!/usr/bin/env node
import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { AtfSession, DEFAULT_BASE_URL } from "./session.js";
const { values } = parseArgs({
    options: {
        out: { type: "string", short: "o", default: "aftbooru-cookies.txt" },
        "base-url": { type: "string", default: DEFAULT_BASE_URL },
        quiet: { type: "boolean", short: "q", default: false },
    },
});
const log = values.quiet ? () => { } : (msg) => console.error(msg);
const session = new AtfSession({
    baseUrl: values["base-url"],
    onEvent: (e) => {
        if (e.type === "solved")
            log(`[+] solved nonce=${e.nonce} in ${e.ms}ms`);
        else if (e.type === "unlocked")
            log("[+] unlocked");
        else if (e.type === "challenge")
            log(`[*] challenge ${e.attempt}`);
        else if (e.type === "retry")
            log(`[*] ${e.status}, retry ${e.attempt}`);
    },
});
const check = await session.request("/posts.json?limit=1");
if (!check.ok) {
    log(`[-] still blocked (${check.status})`);
    process.exit(1);
}
await writeFile(values.out, session.jar.toNetscape(), "utf8");
log(`[+] wrote ${values.out}`);
//# sourceMappingURL=cli.js.map