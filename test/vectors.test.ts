import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkRecipient, type SendContext } from "../src/guard.ts";

interface Case {
  name: string;
  address: string;
  context: SendContext;
  expect: { verdict: string; lands: string | null; receiver: string | null; public: boolean | null; fallback: boolean | null };
}
const { cases } = JSON.parse(readFileSync(new URL("../vectors/payability.json", import.meta.url), "utf8")) as { cases: Case[] };

test("every committed payability vector matches the implementation", () => {
  assert.ok(cases.length >= 90);
  for (const c of cases) {
    const v = checkRecipient(c.address, c.context);
    assert.deepEqual(
      { verdict: v.verdict, lands: v.lands ?? null, receiver: v.receiver ?? null, public: v.public ?? null, fallback: v.fallback ?? null },
      c.expect,
      c.name,
    );
  }
});

test("vectors cover H - 1, H and H + 1 around NU6.3 and NU8 for every Sapling-bearing case and funding pool", () => {
  const names: string[] = (JSON.parse(readFileSync(new URL("../vectors/payability.json", import.meta.url), "utf8")).cases as { name: string }[]).map((c) => c.name);
  for (const base of ["R0 UA, P2PKH + Sapling (zcash-test-vectors unified_address #0)", "R0 UA, Sapling only", "R0 UA, P2SH + Sapling", "Sapling zs1"]) {
    for (const funds of ["transparent", "sapling", "ironwood", "coinbase"]) {
      for (const at of ["before NU8", "at NU8", "at NU8 + 1"]) assert.ok(names.includes(`${base}; ${at}; from ${funds}`), `${base}; ${at}; from ${funds}`);
      for (const at of ["before NU6.3", "at NU6.3", "at NU6.3 + 1"]) {
        if (funds === "ironwood" && at === "before NU6.3") continue; // Ironwood funds can't exist before NU6.3
        assert.ok(names.includes(`${base}; ${at}; from ${funds}`), `${base}; ${at}; from ${funds}`);
      }
    }
  }
  for (const at of ["before NU8", "at NU8", "at NU8 + 1"]) {
    assert.ok(names.includes(`P2PKH + Sapling UA, sender opting into the proposed public fallback; ${at}; from ironwood`), at);
  }
});

test("vectors cover H - 1, H and H + 1 around NU6.3 and NU8 on Testnet, for Sapling-bearing addresses", () => {
  const all = (JSON.parse(readFileSync(new URL("../vectors/payability.json", import.meta.url), "utf8")).cases as Case[]);
  for (const base of ["Testnet R0 UA, P2PKH + Sapling", "Testnet Sapling ztestsapling"]) {
    for (const funds of ["transparent", "sapling", "ironwood", "coinbase"]) {
      for (const at of ["before NU8", "at NU8", "at NU8 + 1", "before NU6.3", "at NU6.3", "at NU6.3 + 1"]) {
        if (funds === "ironwood" && at === "before NU6.3") continue;
        const c = all.find((x) => x.name === `${base}; ${at}; from ${funds}`);
        assert.ok(c, `${base}; ${at}; from ${funds}`);
        assert.equal(c.context.network, "test", c.name);
      }
    }
  }
});

test("a vector pins step 7 order: unknown MUST-understand item and a sender without Revision 2", () => {
  const all = (JSON.parse(readFileSync(new URL("../vectors/payability.json", import.meta.url), "utf8")).cases as Case[]);
  const c = all.find((x) => x.name.startsWith("zu with an unknown MUST-understand item, sender without ZIP 316 Revision 2"));
  assert.ok(c);
  assert.equal(c.expect.verdict, "wallet_cannot_pay");
});

test("a vector checks that an expiry time with no current time is not payable", () => {
  const all = (JSON.parse(readFileSync(new URL("../vectors/payability.json", import.meta.url), "utf8")).cases as Case[]);
  const c = all.find((x) => x.name.startsWith("R2 zu, Orchard, expiry time 1800000000; no current time"));
  assert.ok(c);
  assert.equal(c.context.time, undefined);
  assert.equal(c.expect.verdict, "wallet_cannot_pay");
});
