import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shouldAskAgain, type Side } from "../src/rebuild.ts";

interface Case {
  name: string;
  address: string;
  before: Side;
  after: Side;
  expect: { askAgain: boolean; reason: string };
}
const { cases } = JSON.parse(readFileSync(new URL("../vectors/rebuild.json", import.meta.url), "utf8")) as { cases: Case[] };

test("every committed rebuild vector matches the implementation", () => {
  assert.ok(cases.length >= 8);
  for (const c of cases) {
    assert.deepEqual(shouldAskAgain(c.address, c.before, c.after), c.expect, c.name);
  }
});

test("a changed fee, extra change outputs, or reshuffled inputs are a re-check, not new consent", () => {
  const recheckOnly = cases.filter((c) => /fee raised|fee lowered|reshuffled|extra change output/.test(c.name));
  assert.equal(recheckOnly.length, 4, "expected the fee, reshuffle and change-output carve-outs");
  for (const c of recheckOnly) {
    assert.equal(c.expect.askAgain, false, c.name);
    assert.equal(c.expect.reason, "nothing that needs consent changed", c.name);
  }
});

test("a new transparent address or a new recipient output asks again", () => {
  const newAddr = cases.find((c) => c.name.includes("new transparent address"));
  assert.ok(newAddr, "new transparent address case");
  assert.equal(newAddr.expect.askAgain, true);
  assert.equal(newAddr.expect.reason, "a new transparent address is linked");

  const extraOut = cases.find((c) => c.name.includes("extra recipient output"));
  assert.ok(extraOut, "extra recipient output case");
  assert.equal(extraOut.expect.askAgain, true);
  assert.equal(extraOut.expect.reason, "a recipient output was added or removed");
});

test("a changed verdict or Receiver asks again, in that order of precedence", () => {
  const verdict = cases.find((c) => c.name.includes("becomes cannot_pay_from_these_funds"));
  assert.ok(verdict, "verdict-change case");
  assert.deepEqual(verdict.expect, { askAgain: true, reason: "verdict changed" });

  const receiver = cases.find((c) => c.name.includes("falls back orchard -> sapling"));
  assert.ok(receiver, "receiver-change case");
  assert.deepEqual(receiver.expect, { askAgain: true, reason: "receiver changed" });
});

test("reshuffling the same transparent inputs is treated as the same set, regardless of order", () => {
  const reshuffle = cases.find((c) => c.name.includes("reshuffled"));
  assert.ok(reshuffle, "reshuffle case");
  assert.deepEqual(
    [...reshuffle.before.build.tIn].sort(),
    [...reshuffle.after.build.tIn].sort(),
    "the reshuffle case must keep the same set of input addresses",
  );
  assert.equal(reshuffle.expect.askAgain, false);
});
