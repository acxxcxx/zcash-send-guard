import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { blake2s, saplingReceiverValid, orchardReceiverValid, jubjubDecode } from "../src/curves.ts";
import { hex, unhex } from "../src/primitives.ts";

type Row = (string | number | null)[];
const rows = (name: string): Row[] => (JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8")) as Row[]).slice(2);

test("BLAKE2s-256 matches RFC 7693 Appendix B ('abc')", () => {
  assert.equal(hex(blake2s(new TextEncoder().encode("abc"), 32)), "508c5e8c327c14e2e1a72ba34eeb452f37458b209ed63a294d999b4c86675982");
});

test("every Sapling and Orchard receiver in the ZIP 316 vectors is valid", () => {
  let s = 0;
  let o = 0;
  for (const name of ["unified_address", "unified_address_r2"]) {
    for (const r of rows(name)) {
      if (r[2]) { assert.ok(saplingReceiverValid(unhex(r[2] as string)), `sapling ${r[2]}`); s++; }
      if (r[3]) { assert.ok(orchardReceiverValid(unhex(r[3] as string)), `orchard ${r[3]}`); o++; }
    }
  }
  assert.ok(s > 20 && o > 20);
});

const D = "d8ef8293d26de832e7193f"; // a valid diversifier (from the vectors)

test("Sapling: identity, low-order, off-curve and non-canonical pk_d are rejected", () => {
  const good = unhex("d8ef8293d26de832e7193f296ba1922d90f122c6135bc231eebd91efdb03b1a8606771cd4fd6480574d43e");
  assert.ok(saplingReceiverValid(good));
  const withPk = (pk: string): Uint8Array => unhex(D + pk);
  // identity (u = 0, v = 1)
  assert.equal(saplingReceiverValid(withPk("01" + "00".repeat(31))), false);
  // order-2 point (u = 0, v = -1): v = q - 1
  assert.equal(saplingReceiverValid(withPk(leHex(Q - 1n))), false);
  // v >= q (non-canonical)
  assert.equal(saplingReceiverValid(withPk(leHex(Q + 1n))), false);
  // u = 0 with the sign bit set (non-canonical encoding of the identity)
  assert.equal(saplingReceiverValid(withPk("01" + "00".repeat(30) + "80")), false);
});

test("Sapling: an invalid diversifier is rejected", () => {
  const good = unhex("d8ef8293d26de832e7193f296ba1922d90f122c6135bc231eebd91efdb03b1a8606771cd4fd6480574d43e");
  let found = 0;
  for (let i = 0; i < 64 && found === 0; i++) {
    const bad = good.slice();
    bad[0] = i;
    if (!saplingReceiverValid(bad)) found++;
  }
  assert.ok(found > 0, "about half of all diversifiers are invalid, so one of 64 should be");
});

test("Orchard: identity and off-curve pk_d are rejected", () => {
  const good = unhex("d4714ee761d1ae823b6972152e20957fefa3f6e3129ea4dfb0a9e98703a63dab929589d6dc51c970f935b3");
  assert.ok(orchardReceiverValid(good));
  const withPk = (pk: Uint8Array): Uint8Array => Uint8Array.from([...good.subarray(0, 11), ...pk]);
  assert.equal(orchardReceiverValid(withPk(new Uint8Array(32))), false); // identity
  assert.equal(orchardReceiverValid(withPk(unhex(leHex(P)))), false); // x = p, non-canonical
  let offCurve = 0;
  for (let x = 1n; x < 40n; x++) if (!orchardReceiverValid(withPk(unhex(leHex(x))))) offCurve++;
  assert.ok(offCurve > 5, "about half of all x have no point");
});

test("Jubjub decoding returns null for points not on the curve", () => {
  let bad = 0;
  for (let v = 2n; v < 40n; v++) if (jubjubDecode(unhex(leHex(v))) === null) bad++;
  assert.ok(bad > 5);
});

const Q = 0x73eda753299d7d483339d80809a1d80553bda402fffe5bfeffffffff00000001n;
const P = 0x40000000000000000000000000000000224698fc094cf91b992d30ed00000001n;
function leHex(n: bigint): string {
  const b = new Uint8Array(32);
  for (let i = 0; i < 32; i++) b[i] = Number((n >> BigInt(8 * i)) & 0xffn);
  return hex(b);
}
