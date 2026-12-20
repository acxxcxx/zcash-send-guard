import { test } from "node:test";
import assert from "node:assert/strict";
import { checkRecipient, checkPayoutBatch, minerAddressFromUsername, ACTIVATION } from "../src/index.ts";
import { encodeUnified } from "../src/decode.ts";
import { bech32Encode, unhex } from "../src/primitives.ts";

const PQ = unhex("01198acbcfdde71dd5f75de93181ae31f614872522646523a10cced7edfbb85f40");
const ORCHARD = unhex("d4714ee761d1ae823b6972152e20957fefa3f6e3129ea4dfb0a9e98703a63dab929589d6dc51c970f935b3");
const SAPLING = unhex("d8ef8293d26de832e7193f296ba1922d90f122c6135bc231eebd91efdb03b1a8606771cd4fd6480574d43e");
const P2PKH = unhex("7bb83570b8fae146e03c5331a020b1e0892f631d");
const o = { typecode: 3, data: ORCHARD };
const s = { typecode: 2, data: SAPLING };
const t = { typecode: 0, data: P2PKH };
const pq = { typecode: 4, data: PQ };
const NU8 = ACTIVATION.nu8.main;
const NU63 = ACTIVATION.nu6_3.main;
const T1 = "t1V9mnyk5Z5cTNMCkLbaDwSskgJZucTLdgW";
const TEX = "tex10wur2u9clts5dcpu2vc6qg93uzyj7cca2xm732";
const ZS = bech32Encode("zs", SAPLING, "bech32");
const after = { network: "main" as const, height: NU8 + 100 };

test("coinbase: Sapling is closed from NU8 (ZIP 219), open before", () => {
  const v = checkRecipient(ZS, { ...after, funds: "coinbase" });
  assert.equal(v.verdict, "cannot_pay_from_these_funds");
  assert.match(v.rule, /ZIP 219/);
  assert.equal(checkRecipient(ZS, { network: "main", height: NU8 - 1, funds: "coinbase" }).lands, "sapling");
});

test("coinbase: an Orchard receiver lands in Ironwood after NU6.3 (ZIP 213), Orchard before", () => {
  const ua = encodeUnified("zu", "main", [o]);
  assert.equal(checkRecipient(ua, { ...after, funds: "coinbase" }).lands, "ironwood");
  assert.equal(checkRecipient(ua, { network: "main", height: NU63 - 1, funds: "coinbase" }).lands, "orchard");
});

test("coinbase: a UA with Sapling + P2PKH after NU8 pays the transparent receiver, as Zebra 8 does", () => {
  const v = checkRecipient(encodeUnified("u", "main", [t, s]), { ...after, funds: "coinbase" });
  assert.equal(v.verdict, "pay_public");
  assert.equal(v.receiver, "p2pkh");
  assert.equal(v.fallback, true);
  assert.equal(checkRecipient(encodeUnified("u", "main", [s]), { ...after, funds: "coinbase" }).verdict, "cannot_pay_from_these_funds");
});

test("coinbase: transparent lands public and the message says it must be shielded before it is spent", () => {
  const v = checkRecipient(T1, { ...after, funds: "coinbase" });
  assert.equal(v.verdict, "pay_public");
  assert.match(v.message, /shield/i);
});

test("coinbase: a PQ receiver is payable only by a v7 coinbase, from NU8 (ZIP 248)", () => {
  const ua = encodeUnified("tu", "main", [pq]);
  assert.equal(checkRecipient(ua, { ...after, funds: "coinbase" }).lands, "pq");
  assert.equal(checkRecipient(ua, { network: "main", height: NU8 - 1, funds: "coinbase" }).verdict, "not_yet_payable");
});

test("coinbase: TEX can't receive coinbase (ZIP 320: only funds from transparent inputs)", () => {
  const v = checkRecipient(TEX, { ...after, funds: "coinbase" });
  assert.equal(v.verdict, "cannot_pay_from_these_funds");
  assert.match(v.rule, /ZIP 320/);
});

test("miner usernames: the worker suffix is stripped", () => {
  assert.equal(minerAddressFromUsername(`${T1}.rig1`), T1);
  assert.equal(minerAddressFromUsername(`  ${T1}  `), T1);
  assert.equal(minerAddressFromUsername(T1), T1);
});

test("payout batch: unpayable recipients are held back, the rest are paid", () => {
  const ua = encodeUnified("zu", "main", [o]);
  const batch = { [T1]: 1.5, [ZS]: 2, [ua]: 0.25, "garbage.rig": 1 };
  const r = checkPayoutBatch(batch, { ...after, funds: "ironwood" });
  assert.deepEqual(Object.keys(r.pay).sort(), [T1, ua].sort());
  assert.equal(r.pay[T1], 1.5);
  assert.deepEqual(r.held.map((h) => [h.address, h.verdict.verdict]).sort(), [
    ["garbage.rig", "invalid"],
    [ZS, "cannot_pay_from_these_funds"],
  ].sort());
  assert.equal(r.held.find((h) => h.address === ZS)?.amount, 2);
});

test("payout batch: an empty batch pays nothing and holds nothing", () => {
  assert.deepEqual(checkPayoutBatch({}, { ...after, funds: "ironwood" }), { pay: {}, twoSteps: {}, held: [] });
});

test("payout batch: TEX recipients paid from shielded funds are also listed as two-step payouts (ZIP 320)", () => {
  const batch = { [T1]: 1.5, [TEX]: 0.75 };
  const shielded = checkPayoutBatch(batch, { ...after, funds: "ironwood" });
  assert.deepEqual(shielded.pay, batch);
  assert.deepEqual(shielded.twoSteps, { [TEX]: 0.75 });
  // from transparent funds a TEX address is paid in one step
  assert.deepEqual(checkPayoutBatch(batch, { ...after, funds: "transparent" }).twoSteps, {});
});
