import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decodeRecipient, encodeUnified } from "../src/decode.ts";
import { bech32Encode, f4jumble, hex, unhex } from "../src/primitives.ts";

type Row = (string | number | null)[];
const rows = (name: string): Row[] => (JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8")) as Row[]).slice(2);

test("ZIP 316 Revision 0 vectors: receivers decode, unknown typecodes are ignored", () => {
  const vs = rows("unified_address");
  assert.ok(vs.length > 10);
  for (const [p2pkh, p2sh, sapling, orchard, unknownTc, , ua] of vs) {
    const d = decodeRecipient(ua as string);
    assert.equal(d.ok, true, `${ua}: ${d.ok ? "" : d.error}`);
    if (!d.ok || d.kind !== "unified") throw new Error("expected a unified address");
    assert.equal(d.revision, 0);
    assert.equal(d.network, "main");
    assert.equal(d.receivers.p2pkh ? hex(d.receivers.p2pkh) : null, p2pkh);
    assert.equal(d.receivers.p2sh ? hex(d.receivers.p2sh) : null, p2sh);
    assert.equal(d.receivers.sapling ? hex(d.receivers.sapling) : null, sapling);
    assert.equal(d.receivers.orchard ? hex(d.receivers.orchard) : null, orchard);
    assert.deepEqual(d.ignoredTypecodes, unknownTc === null ? [] : [unknownTc]);
  }
});

test("ZIP 316 Revision 2 vectors: zu/tu prefixes, receivers and expiry metadata", () => {
  const vs = rows("unified_address_r2");
  assert.equal(vs.length, 60);
  for (const [p2pkh, p2sh, sapling, orchard, expH, expT, ua] of vs) {
    const d = decodeRecipient(ua as string);
    assert.equal(d.ok, true, `${ua}: ${d.ok ? "" : d.error}`);
    if (!d.ok || d.kind !== "unified") throw new Error("expected a unified address");
    assert.equal(d.revision, 2);
    assert.equal(d.prefix, (ua as string).startsWith("zu") ? "zu" : "tu");
    assert.equal(d.receivers.p2pkh ? hex(d.receivers.p2pkh) : null, p2pkh);
    assert.equal(d.receivers.p2sh ? hex(d.receivers.p2sh) : null, p2sh);
    assert.equal(d.receivers.sapling ? hex(d.receivers.sapling) : null, sapling);
    assert.equal(d.receivers.orchard ? hex(d.receivers.orchard) : null, orchard);
    assert.equal(d.expiryHeight ?? null, expH);
    assert.equal(d.expiryTime === undefined ? null : Number(d.expiryTime), expT);
  }
});

test("the encoder reproduces every Revision 0 and Revision 2 vector byte for byte", () => {
  for (const name of ["unified_address", "unified_address_r2"]) {
    for (const r of rows(name)) {
      const ua = r[6] as string;
      const d = decodeRecipient(ua);
      if (!d.ok || d.kind !== "unified") throw new Error(ua);
      assert.equal(encodeUnified(d.prefix, d.network, d.items), ua);
    }
  }
});

test("ZIP 320 vectors: t1 and tex1 decode to the same P2PKH hash", () => {
  for (const [t, hash, tex] of rows("zip_0320")) {
    const a = decodeRecipient(t as string);
    const b = decodeRecipient(tex as string);
    assert.ok(a.ok && a.kind === "p2pkh" && hex(a.hash) === hash);
    assert.ok(b.ok && b.kind === "tex" && hex(b.hash) === hash && b.network === "main");
  }
});

test("a TEX string with a Bech32 (not Bech32m) checksum is invalid", () => {
  // Same 20 bytes as the first ZIP 320 vector, re-encoded with the Bech32 constant.
  const d = decodeRecipient(encodeBech32ForTest("tex", unhex("7bb83570b8fae146e03c5331a020b1e0892f631d"), 1));
  assert.equal(d.ok, false);
});

const PQ = unhex("01198acbcfdde71dd5f75de93181ae31f614872522646523a10cced7edfbb85f40"); // zip_0333 vector 0 receiver
const ORCHARD = unhex("d4714ee761d1ae823b6972152e20957fefa3f6e3129ea4dfb0a9e98703a63dab929589d6dc51c970f935b3");
const SAPLING = unhex("d8ef8293d26de832e7193f296ba1922d90f122c6135bc231eebd91efdb03b1a8606771cd4fd6480574d43e");
const P2PKH = unhex("7bb83570b8fae146e03c5331a020b1e0892f631d");

test("ZIP 273: a tu address with only a PQ receiver decodes, scheme and commitment split out", () => {
  const ua = encodeUnified("tu", "main", [{ typecode: 4, data: PQ }]);
  assert.ok(ua.startsWith("tu1"));
  const d = decodeRecipient(ua);
  assert.ok(d.ok && d.kind === "unified");
  assert.equal(d.receivers.pq?.scheme, 1);
  assert.equal(hex(d.receivers.pq?.commitment ?? new Uint8Array()), hex(PQ.subarray(1)));
});

test("ZIP 273: PQ + Orchard is allowed; PQ with P2PKH, P2SH or Sapling is rejected", () => {
  const ok = decodeRecipient(encodeUnified("tu", "main", [{ typecode: 3, data: ORCHARD }, { typecode: 4, data: PQ }]));
  assert.ok(ok.ok);
  for (const other of [{ typecode: 0, data: P2PKH }, { typecode: 1, data: P2PKH }, { typecode: 2, data: SAPLING }]) {
    const d = decodeRecipient(encodeUnified("tu", "main", [other, { typecode: 4, data: PQ }]));
    assert.equal(d.ok, false, `typecode ${other.typecode}`);
  }
});

test("ZIP 273: a PQ receiver of the wrong length, or in a zu address, is rejected", () => {
  assert.equal(decodeRecipient(encodeUnified("tu", "main", [{ typecode: 3, data: ORCHARD }, { typecode: 4, data: PQ.subarray(1) }])).ok, false);
  assert.equal(decodeRecipient(encodeUnified("zu", "main", [{ typecode: 3, data: ORCHARD }, { typecode: 4, data: PQ }])).ok, false);
});

test("a PQ receiver in a Revision 0 u address is accepted when consuming, as librustzcash does", () => {
  const d = decodeRecipient(encodeUnified("u", "main", [{ typecode: 3, data: ORCHARD }, { typecode: 4, data: PQ }]));
  assert.ok(d.ok && d.kind === "unified" && d.receivers.pq);
  // ...but a Revision 0 address still needs a shielded receiver
  assert.equal(decodeRecipient(encodeUnified("u", "main", [{ typecode: 4, data: PQ }])).ok, false);
});

test("ZIP 316 structure rules", () => {
  // zu with a transparent receiver
  assert.equal(decodeRecipient(encodeUnified("zu", "main", [{ typecode: 0, data: P2PKH }, { typecode: 3, data: ORCHARD }])).ok, false);
  // Revision 0 needs a shielded receiver
  assert.equal(decodeRecipient(encodeUnified("u", "main", [{ typecode: 0, data: P2PKH }])).ok, false);
  // Revision 2 tu may be transparent-only
  assert.equal(decodeRecipient(encodeUnified("tu", "main", [{ typecode: 0, data: P2PKH }])).ok, true);
  // both P2PKH and P2SH
  assert.equal(decodeRecipient(encodeUnified("tu", "main", [{ typecode: 0, data: P2PKH }, { typecode: 1, data: P2PKH }])).ok, false);
  // items out of order
  assert.equal(decodeRecipient(encodeUnified("u", "main", [{ typecode: 3, data: ORCHARD }, { typecode: 2, data: SAPLING }], { keepOrder: true })).ok, false);
  // Revision 0 with a MUST-understand metadata item
  assert.equal(decodeRecipient(encodeUnified("u", "main", [{ typecode: 3, data: ORCHARD }, { typecode: 0xe0, data: unhex("01000000") }])).ok, false);
  // metadata only
  assert.equal(decodeRecipient(encodeUnified("tu", "main", [{ typecode: 0xc5, data: new Uint8Array(20) }, { typecode: 0xe0, data: unhex("01000000") }])).ok, false);
  // non-canonical compactSize length (0xfd 0x14 0x00 for 20) is rejected: build it by hand
  assert.equal(decodeRecipient(rawUnified("tu", [0x00, 0xfd, 0x14, 0x00, ...P2PKH, 0x03, 43, ...ORCHARD])).ok, false);
  assert.equal(decodeRecipient(rawUnified("tu", [0x00, 0x14, ...P2PKH, 0x03, 43, ...ORCHARD])).ok, true);
});

test("an unknown MUST-understand item makes the address unsupported, not invalid", () => {
  const d = decodeRecipient(encodeUnified("zu", "main", [{ typecode: 3, data: ORCHARD }, { typecode: 0xe5, data: unhex("00") }]));
  assert.ok(d.ok && d.kind === "unified");
  assert.deepEqual(d.unknownMustUnderstand, [0xe5]);
});

test("testnet prefixes", () => {
  const d = decodeRecipient(encodeUnified("tu", "test", [{ typecode: 3, data: ORCHARD }, { typecode: 4, data: PQ }]));
  assert.ok(d.ok && d.network === "test");
  assert.ok(encodeUnified("zu", "test", [{ typecode: 3, data: ORCHARD }]).startsWith("zutest1"));
  assert.ok(encodeUnified("u", "test", [{ typecode: 3, data: ORCHARD }]).startsWith("utest1"));
});

test("Sapling, Sprout and transparent strings", () => {
  const zs = encodeBech32ForTest("zs", SAPLING, 1);
  assert.deepEqual(pick(decodeRecipient(zs)), { ok: true, kind: "sapling", network: "main" });
  assert.deepEqual(pick(decodeRecipient(encodeBech32ForTest("ztestsapling", SAPLING, 1))), { ok: true, kind: "sapling", network: "test" });
  assert.equal(decodeRecipient(encodeBech32ForTest("zs", SAPLING, 0x2bc830a3)).ok, false); // Sapling uses Bech32, not Bech32m
  assert.deepEqual(pick(decodeRecipient("t1V9mnyk5Z5cTNMCkLbaDwSskgJZucTLdgW")), { ok: true, kind: "p2pkh", network: "main" });
  assert.equal(decodeRecipient("t1V9mnyk5Z5cTNMCkLbaDwSskgJZucTLdgX").ok, false);
  assert.equal(decodeRecipient("").ok, false);
  assert.equal(decodeRecipient("bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq").ok, false);
});

test("surrounding whitespace is trimmed; mixed case is rejected", () => {
  assert.equal(decodeRecipient("  t1V9mnyk5Z5cTNMCkLbaDwSskgJZucTLdgW\n").ok, true);
  assert.equal(decodeRecipient("TEX10WUR2U9CLTS5DCPU2VC6QG93UZYJ7CCA2XM732").ok, true);
  assert.equal(decodeRecipient("Tex10wur2u9clts5dcpu2vc6qg93uzyj7cca2xm732").ok, false);
});

function rawUnified(hrp: string, body: number[]): string {
  const pad = new Uint8Array(16);
  pad.set(new TextEncoder().encode(hrp));
  return bech32Encode(hrp, f4jumble(Uint8Array.from([...body, ...pad])), "bech32m");
}

function pick(d: ReturnType<typeof decodeRecipient>): unknown {
  return d.ok ? { ok: true, kind: d.kind, network: d.network } : { ok: false };
}

// Test helper: Bech32/Bech32m with a chosen constant, to build strings the decoder must accept or reject.
function encodeBech32ForTest(hrp: string, data: Uint8Array, constant: number): string {
  const CH = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
  const words: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const b of data) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      words.push((acc >> bits) & 31);
    }
  }
  if (bits > 0) words.push((acc << (5 - bits)) & 31);
  const G = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  const poly = (vs: number[]): number => {
    let c = 1;
    for (const v of vs) {
      const top = c >>> 25;
      c = ((c & 0x1ffffff) << 5) ^ v;
      for (let i = 0; i < 5; i++) if ((top >>> i) & 1) c ^= G[i] ?? 0;
    }
    return c >>> 0;
  };
  const exp = [...hrp].map((c) => c.charCodeAt(0) >> 5).concat([0], [...hrp].map((c) => c.charCodeAt(0) & 31));
  const pm = (poly([...exp, ...words, 0, 0, 0, 0, 0, 0]) ^ constant) >>> 0;
  const chk = Array.from({ length: 6 }, (_, i) => (pm >>> (5 * (5 - i))) & 31);
  return `${hrp}1${[...words, ...chk].map((w) => CH[w]).join("")}`;
}
