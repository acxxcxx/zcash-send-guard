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
