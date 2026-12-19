#!/usr/bin/env node
"use strict";
// zcash-send-guard <address> [--network main|test] [--height N] [--funds transparent|sapling|ironwood|coinbase] [--json]
// Without --funds, prints the verdict for each funding pool.
Object.defineProperty(exports, "__esModule", { value: true });
const guard_ts_1 = require("./guard.js");
const args = process.argv.slice(2);
const flag = (name) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : undefined;
};
const address = args.find((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1]?.startsWith("--") && args[i - 1] !== "--json"));
if (!address) {
    console.error("usage: zcash-send-guard <address> [--network main|test] [--height N] [--funds transparent|sapling|ironwood|coinbase] [--json]");
    process.exit(2);
}
const network = (flag("network") ?? "main");
const h = flag("height");
const ctx = { network, ...(h ? { height: Number(h) } : {}), time: Math.floor(Date.now() / 1000) };
const funds = flag("funds");
const result = funds ? (0, guard_ts_1.checkRecipient)(address, { ...ctx, funds }) : (0, guard_ts_1.whoCanPay)(address, ctx);
if (args.includes("--json"))
    console.log(JSON.stringify(result, null, 2));
else {
    const rows = funds ? { [funds]: result } : result;
    for (const [f, v] of Object.entries(rows)) {
        console.log(`from ${f} funds: ${v.verdict}${v.lands ? ` (lands: ${v.lands})` : ""}\n  ${v.message}\n  [${v.rule}]`);
    }
}
