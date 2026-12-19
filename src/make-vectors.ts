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
};

const FUNDS = ["transparent", "sapling", "ironwood"] as const;
const heights: [string, number][] = [["after NU8", NU8 + 100], ["before NU8", NU8 - 1], ["before NU6.3", NU63 - 1]];
const cases: unknown[] = [];
for (const [name, address] of Object.entries(A)) {
  const hs = /PQ|Sapling|Orchard|UA/.test(name) && !/Testnet|expiry|MUST|forbidden/.test(name) ? heights : heights.slice(0, 1);
  for (const [hn, height] of hs) {
    for (const funds of FUNDS) {
      if (funds === "ironwood" && height < NU63) continue;
      const ctx: SendContext = { network: "main", height, funds };
      if (/expiry time/.test(name)) ctx.time = 1_800_000_001;
      const v = checkRecipient(address, ctx);
      cases.push({ name: `${name}; ${hn}; from ${funds}`, address, context: ctx, expect: { verdict: v.verdict, lands: v.lands ?? null, receiver: v.receiver ?? null, public: v.public ?? null, fallback: v.fallback ?? null } });
    }
  }
}
for (const [name, address, sender] of [
  ["TEX, sender without ZIP 320", A["TEX (zcash-test-vectors zip_0320 #0)"], { tex: false }],
  ["TEX, sender without two-step TEX", A["TEX (zcash-test-vectors zip_0320 #0)"], { twoStepTex: false }],
  ["PQ only, sender without ZIP 273", A["R2 tu, PQ only (ZIP 333 receiver #0)"], { pq: false }],
  ["Orchard + PQ, sender without ZIP 273", A["R2 tu, Orchard + PQ"], { pq: false }],
  ["zu, sender without ZIP 316 Revision 2", A["R2 zu, Orchard only"], { revision2: false }],
] as const) {
  const ctx: SendContext = { network: "main", height: NU8 + 100, funds: "ironwood", sender };
  const v = checkRecipient(address as string, ctx);
  cases.push({ name: `${name}; after NU8; from ironwood`, address, context: ctx, expect: { verdict: v.verdict, lands: v.lands ?? null, receiver: v.receiver ?? null, public: v.public ?? null, fallback: v.fallback ?? null } });
}

console.log(JSON.stringify({ description: "Recipient payability vectors (draft ZIP Recipient Payability). context.height is the height of the block the payment is mined in; sender capabilities default to true.", source: "https://github.com/cryppit/zcash-send-guard", cases }, null, 2));
