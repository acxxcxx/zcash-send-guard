#!/usr/bin/env node
// zcash-send-guard <address> [--network main|test] [--height N] [--funds transparent|sapling|ironwood|coinbase] [--json]
// Without --funds, prints the verdict for each funding pool.

import { checkRecipient, whoCanPay, type Funds } from "./guard.ts";
import type { Network } from "./decode.ts";

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const address = args.find((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1]?.startsWith("--") && args[i - 1] !== "--json"));
if (!address) {
  console.error("usage: zcash-send-guard <address> [--network main|test] [--height N] [--funds transparent|sapling|ironwood|coinbase] [--json]");
  process.exit(2);
}
const network = (flag("network") ?? "main") as Network;
const h = flag("height");
const ctx = { network, ...(h ? { height: Number(h) } : {}), time: Math.floor(Date.now() / 1000) };
const funds = flag("funds") as Funds | undefined;
const result = funds ? checkRecipient(address, { ...ctx, funds }) : whoCanPay(address, ctx);
if (args.includes("--json")) console.log(JSON.stringify(result, null, 2));
else {
  const rows = funds ? { [funds]: result } : result;
  for (const [f, v] of Object.entries(rows) as [string, { verdict: string; lands?: string; message: string; rule: string }][]) {
    console.log(`from ${f} funds: ${v.verdict}${v.lands ? ` (lands: ${v.lands})` : ""}\n  ${v.message}\n  [${v.rule}]`);
  }
}
