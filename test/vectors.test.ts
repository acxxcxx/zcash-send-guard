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
