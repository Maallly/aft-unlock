#!/usr/bin/env node
import { parseArgs } from "node:util";
import { AtfSession, DEFAULT_BASE_URL } from "./session.js";

const { values } = parseArgs({
  options: {
    out: { type: "string", short: "o", default: "aftbooru-cookies.txt" },
    "base-url": { type: "string", default: DEFAULT_BASE_URL },
    wait: { type: "boolean", default: false },
    quiet: { type: "boolean", short: "q", default: false },
  },
});

const log = values.quiet ? () => {} : (msg: string) => console.error(msg);
const session = new AtfSession({
  baseUrl: values["base-url"],
  waitForDelay: values.wait,
  onEvent: (e) => {
    if (e.type === "solved") log(`[+] solved nonce=${e.nonce} in ${e.ms}ms`);
    else if (e.type === "unlocked") log("[+] unlocked");
    else if (e.type === "challenge") log(`[*] challenge ${e.attempt}`);
    else if (e.type === "retry") log(`[*] ${e.status}, retry ${e.attempt}`);
  },
});

const check = await session.request("/post.json?limit=1");
if (!check.ok) {
  log(`[-] still blocked (${check.status})`);
  process.exit(1);
}
await session.saveCookies(values.out);
log(`[+] wrote ${values.out}`);
