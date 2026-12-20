// Prints vectors/payability.json: recipient payability cases any implementation can be checked against.
// Addresses come from zcash-test-vectors (ZIP 316 R0/R2, ZIP 320, ZIP 333 receivers) or are built from their bytes.

import { checkRecipient, ACTIVATION, type SendContext } from "./guard.ts";
import { encodeUnified } from "./decode.ts";
import { base58CheckEncode, bech32Encode, unhex } from "./primitives.ts";

const PQ = unhex("01198acbcfdde71dd5f75de93181ae31f614872522646523a10cced7edfbb85f40");
const ORCHARD = unhex("d4714ee761d1ae823b6972152e20957fefa3f6e3129ea4dfb0a9e98703a63dab929589d6dc51c970f935b3");
const SAPLING = unhex("d8ef8293d26de832e7193f296ba1922d90f122c6135bc231eebd91efdb03b1a8606771cd4fd6480574d43e");
const P2PKH = unhex("7bb83570b8fae146e03c5331a020b1e0892f631d");
const o = { typecode: 3, data: ORCHARD };
const s = { typecode: 2, data: SAPLING };
const t = { typecode: 0, data: P2PKH };
const t3 = { typecode: 1, data: P2PKH };
const pq = { typecode: 4, data: PQ };
const le64 = (n: bigint): Uint8Array => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, n, true); return b; };

const NU8 = ACTIVATION.nu8.main;
const NU63 = ACTIVATION.nu6_3.main;
const A: Record<string, string> = {
  "R0 UA, P2PKH + Sapling (zcash-test-vectors unified_address #0)": "u1l8xunezsvhq8fgzfl7404m450nwnd76zshscn6nfys7vyz2ywyh4cc5daaq0c7q2su5lqfh23sp7fkf3kt27ve5948mzpfdvckzaect2jtte308mkwlycj2u0eac077wu70vqcetkxf",
  "R0 UA, Sapling only": encodeUnified("u", "main", [s]),
  "R0 UA, P2SH + Sapling": encodeUnified("u", "main", [t3, s]),
  "R0 UA, P2PKH + Sapling + Orchard": encodeUnified("u", "main", [t, s, o]),
  "R2 zu, Orchard only": encodeUnified("zu", "main", [o]),
  "R2 zu, Orchard, expiry height 2296784 (zcash-test-vectors unified_address_r2)": "zu1jn75qa00cea69xtz3ncl6d4lvxqzzyxq500km3jd4g3gupc5s5hf00gxf9truqgf7n32vhwy0qg3qevvcdgk2e0my9fn269hcjvzsf2umpwq8ew2d2",
  "R2 zu, Orchard, expiry time 1800000000": encodeUnified("zu", "main", [o, { typecode: 0xe1, data: le64(1_800_000_000n) }]),
  "R2 zu, Orchard + unknown MUST-understand 0xE7": encodeUnified("zu", "main", [o, { typecode: 0xe7, data: unhex("00") }]),
  "R2 tu, P2PKH only": encodeUnified("tu", "main", [t]),
  "R2 tu, PQ only (ZIP 333 receiver #0)": encodeUnified("tu", "main", [pq]),
  "R2 tu, Orchard + PQ": encodeUnified("tu", "main", [o, pq]),
  "R2 zu, Orchard, Testnet": encodeUnified("zu", "test", [o]),
  "Sapling zs1": bech32Encode("zs", SAPLING, "bech32"),
  "TEX (zcash-test-vectors zip_0320 #0)": "tex10wur2u9clts5dcpu2vc6qg93uzyj7cca2xm732",
  "P2PKH t1 (zcash-test-vectors zip_0320 #0)": "t1V9mnyk5Z5cTNMCkLbaDwSskgJZucTLdgW",
  "Sprout zc": base58CheckEncode(Uint8Array.from([0x16, 0x9a, ...new Uint8Array(64)])),
  "TEX with a Bech32 checksum": bech32Encode("tex", P2PKH, "bech32"),
  "R2 tu, PQ + Sapling (forbidden combination)": encodeUnified("tu", "main", [s, pq]),
  "R2 tu, PQ with undefined scheme 2": encodeUnified("tu", "main", [{ typecode: 4, data: Uint8Array.from([2, ...PQ.subarray(1)]) }]),
  "R0 UA, Orchard + PQ (accepted by consumers, as in librustzcash)": encodeUnified("u", "main", [o, pq]),
  "Sapling zs1 with an all-zero pk_d (not a subgroup point)": bech32Encode("zs", Uint8Array.from([...SAPLING.subarray(0, 11), ...new Uint8Array(32)]), "bech32"),
  "R2 zu, Orchard receiver with the identity as pk_d": encodeUnified("zu", "main", [{ typecode: 3, data: Uint8Array.from([...ORCHARD.subarray(0, 11), ...new Uint8Array(32)]) }]),
};

const FUNDS = ["transparent", "sapling", "ironwood", "coinbase"] as const;
const heights: [string, number][] = [["after NU8", NU8 + 100], ["before NU8", NU8 - 1], ["before NU6.3", NU63 - 1]];
// H - 1 / H / H + 1 around each upgrade for receivers whose payability changes there ("before" is H - 1).
const boundary: [string, number][] = [["at NU8", NU8], ["at NU8 + 1", NU8 + 1], ["at NU6.3", NU63], ["at NU6.3 + 1", NU63 + 1]];
const cases: unknown[] = [];
for (const [name, address] of Object.entries(A)) {
  const hs = [...(/PQ|Sapling|Orchard|UA/.test(name) && !/Testnet|expiry|MUST|forbidden|undefined scheme|pk_d/.test(name) ? heights : heights.slice(0, 1))];
  if (/Sapling/.test(name) && !/forbidden|pk_d/.test(name)) hs.push(...boundary);
  for (const [hn0, height] of hs) {
    const hn = /expiry height/.test(name) ? "at E_h - 119 (default expiry delta 120)" : hn0;
    for (const funds of FUNDS) {
      const h = /expiry height/.test(name) ? 2_296_784 - 119 : height; // nExpiryHeight h + 120 would pass E_h: must not send
      if (funds === "ironwood" && h < NU63) continue;
      const ctx: SendContext = { network: "main", height: h, funds };
      if (/expiry time/.test(name)) ctx.time = 1_800_000_001;
      const v = checkRecipient(address, ctx);
      cases.push({ name: `${name}; ${hn}; from ${funds}`, address, context: ctx, expect: { verdict: v.verdict, lands: v.lands ?? null, receiver: v.receiver ?? null, public: v.public ?? null, fallback: v.fallback ?? null } });
    }
  }
}
for (const [name, address, sender] of [
  ["TEX, sender without ZIP 320", A["TEX (zcash-test-vectors zip_0320 #0)"], { tex: false }],
  ["P2PKH + Sapling + Orchard UA, transparent-only sender (shielded: false)", A["R0 UA, P2PKH + Sapling + Orchard"], { shielded: false }],
  ["Orchard-only zu, transparent-only sender (shielded: false)", A["R2 zu, Orchard only"], { shielded: false }],
  ["P2PKH + Sapling UA, sender opting into the proposed public fallback", A["R0 UA, P2PKH + Sapling (zcash-test-vectors unified_address #0)"], { allowPublicFallback: true }],
  ["PQ only, sender without ZIP 273", A["R2 tu, PQ only (ZIP 333 receiver #0)"], { pq: false }],
  ["Orchard + PQ, sender without ZIP 273", A["R2 tu, Orchard + PQ"], { pq: false }],
  ["zu, sender without ZIP 316 Revision 2", A["R2 zu, Orchard only"], { revision2: false }],
  ["zu with an unknown MUST-understand item, sender without ZIP 316 Revision 2", A["R2 zu, Orchard + unknown MUST-understand 0xE7"], { revision2: false }],
] as const) {
  // The consented fallback is where a shielded payment turns public, at exactly the NU8 block: H - 1 / H / H + 1.
  const at: [string, number][] = "allowPublicFallback" in sender
    ? [["after NU8", NU8 + 100], ["before NU8", NU8 - 1], ["at NU8", NU8], ["at NU8 + 1", NU8 + 1]] : [["after NU8", NU8 + 100]];
  for (const [hn, height] of at) {
    const ctx: SendContext = { network: "main", height, funds: "shielded" in sender ? "transparent" : "ironwood", sender };
    const v = checkRecipient(address as string, ctx);
    cases.push({ name: `${name}; ${hn}; from ${ctx.funds}`, address, context: ctx, expect: { verdict: v.verdict, lands: v.lands ?? null, receiver: v.receiver ?? null, public: v.public ?? null, fallback: v.fallback ?? null } });
  }
}

// ZIP 316: an address with an expiry time can't be paid when the current time isn't known.
{
  const ctx: SendContext = { network: "main", height: NU8 + 100, funds: "ironwood" };
  const address = A["R2 zu, Orchard, expiry time 1800000000"];
  const v = checkRecipient(address, ctx);
  cases.push({ name: "R2 zu, Orchard, expiry time 1800000000; no current time; after NU8; from ironwood", address, context: ctx, expect: { verdict: v.verdict, lands: v.lands ?? null, receiver: v.receiver ?? null, public: v.public ?? null, fallback: v.fallback ?? null } });
}

// Testnet: H - 1 / H / H + 1 around NU6.3 and NU8 at Testnet's own heights, to catch a Mainnet table used on Testnet.
const T: Record<string, string> = {
  "Testnet R0 UA, P2PKH + Sapling": encodeUnified("u", "test", [t, s]),
  "Testnet Sapling ztestsapling": bech32Encode("ztestsapling", SAPLING, "bech32"),
};
const tn: [string, number][] = [
  ["before NU8", ACTIVATION.nu8.test - 1], ["at NU8", ACTIVATION.nu8.test], ["at NU8 + 1", ACTIVATION.nu8.test + 1],
  ["before NU6.3", ACTIVATION.nu6_3.test - 1], ["at NU6.3", ACTIVATION.nu6_3.test], ["at NU6.3 + 1", ACTIVATION.nu6_3.test + 1],
];
for (const [name, address] of Object.entries(T)) {
  for (const [hn, height] of tn) {
    for (const funds of FUNDS) {
      if (funds === "ironwood" && height < ACTIVATION.nu6_3.test) continue;
      const ctx: SendContext = { network: "test", height, funds };
      const v = checkRecipient(address, ctx);
      cases.push({ name: `${name}; ${hn}; from ${funds}`, address, context: ctx, expect: { verdict: v.verdict, lands: v.lands ?? null, receiver: v.receiver ?? null, public: v.public ?? null, fallback: v.fallback ?? null } });
    }
  }
}

console.log(JSON.stringify({ description: "Recipient payability vectors (draft ZIP Recipient Payability). context.height is the height of the block the payment is mined in; context.expiryDelta defaults to 120; with no context.time, an address with an expiry time is not payable; sender capabilities tex, revision2 and pq default to true, allowPublicFallback to false.", source: "https://github.com/cryppit/zcash-send-guard", cases }, null, 2));
