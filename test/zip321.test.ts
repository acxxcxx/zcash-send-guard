import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parsePaymentRequest, checkPaymentRequest, type PaymentRequest } from "../src/zip321.ts";
import { decodeRecipient } from "../src/decode.ts";
import { ACTIVATION } from "../src/guard.ts";

// Cases from ZIP 321 itself (zcash/zips 7b9e678, 10 Feb 2026) and from librustzcash's zip321 crate tests
// (components/zip321/src/lib.rs at 790911f7cc, 16 Dec 2026), plus our own.

const T_TEST = "tmEZhbWHTpdKMw5it8YDspUXSMGQyFwovpU";
const ZS_TEST = "ztestsapling10yy2ex5dcqkclhc7z7yrnjq2z6feyjad56ptwlfgmy77dmaqqrl9gyhprdx59qgmsnyfska2kez";
const ZS_TEST_2 = "ztestsapling1n65uaftvs2g7075q2x2a04shfk066u3lldzxsrprfrqtzxnhc9ps73v4lhx4l9yfxj46sl0q90k";
const TEX = "tex1s2rt77ggv6q989lr49rkgzmh5slsksa9khdgte";
const SPROUT = "zc8E5gYid86n4bo2Usdq1cpr7PpfoJGzttwBHEEgGhGkLUg7SPPVFNB2AkRFXZ7usfphup5426dt1buMmY3fkYeRrQGLa8y";

// Mainnet addresses from our own payability vectors, picked by kind.
const { cases } = JSON.parse(readFileSync(new URL("../vectors/payability.json", import.meta.url), "utf8")) as { cases: { address: string }[] };
function pick(want: (d: ReturnType<typeof decodeRecipient>) => boolean): string {
  const c = cases.find((x) => want(decodeRecipient(x.address)));
  assert.ok(c, "no vector address of that kind");
  return c.address;
}
const T1 = pick((d) => d.ok && d.kind === "p2pkh" && d.network === "main");
const ZS1 = pick((d) => d.ok && d.kind === "sapling" && d.network === "main");
const UA_FULL = pick((d) => d.ok && d.kind === "unified" && d.network === "main" && d.prefix === "u"
  && !!d.receivers.orchard && !!d.receivers.sapling && !!d.receivers.p2pkh && d.expiryHeight === undefined && d.expiryTime === undefined);

const ok = (r: PaymentRequest) => {
  assert.equal(r.ok, true, r.ok ? "" : JSON.stringify(r.problems));
  return r as Extract<PaymentRequest, { ok: true }>;
};
const codes = (r: PaymentRequest) => (r.ok ? [] : r.problems.map((p) => p.code));
const bad = (uri: string, code: string) => {
  const r = parsePaymentRequest(uri);
  assert.equal(r.ok, false, `${uri} should be refused`);
  assert.ok(codes(r).includes(code as never), `${uri}: expected ${code}, got ${codes(r).join(", ")}`);
};

test("ZIP 321's first valid example: one Sapling payment with a memo and a message", () => {
  const r = ok(parsePaymentRequest(`zcash:${ZS_TEST}?amount=1&memo=VGhpcyBpcyBhIHNpbXBsZSBtZW1vLg&message=Thank%20you%20for%20your%20purchase`));
  assert.equal(r.payments.length, 1);
  const [p] = r.payments;
  assert.equal(p.index, 0);
  assert.equal(p.address, ZS_TEST);
  assert.equal(p.zatoshis, 100_000_000n);
  assert.equal(p.amount, "1");
  assert.equal(p.memoText, "This is a simple memo.");
  assert.equal(p.message, "Thank you for your purchase");
  assert.equal(p.label, null);
});

test("ZIP 321's second valid example: a transparent and a Sapling payment, Unicode memo on the second", () => {
  const r = ok(parsePaymentRequest(`zcash:?address=${T_TEST}&amount=123.456&address.1=${ZS_TEST}&amount.1=0.789&memo.1=VGhpcyBpcyBhIHVuaWNvZGUgbWVtbyDinKjwn6aE8J-PhvCfjok`));
  assert.deepEqual(r.payments.map((p) => [p.index, p.address, p.zatoshis]), [[0, T_TEST, 12_345_600_000n], [1, ZS_TEST, 78_900_000n]]);
  assert.equal(r.payments[1].memoText, "This is a unicode memo ✨🦄🏆🎉");
  assert.equal(r.payments[0].memo, null);
});

test("an empty request and a bare address are valid", () => {
  assert.equal(ok(parsePaymentRequest("zcash:")).payments.length, 0);
  assert.equal(ok(parsePaymentRequest("zcash:?")).payments.length, 0);
  const r = ok(parsePaymentRequest(`zcash:${ZS_TEST_2}`));
  assert.equal(r.payments[0].zatoshis, null);
  assert.equal(r.payments[0].amount, null);
});

test("an empty message is kept as an empty string", () => {
  const r = ok(parsePaymentRequest(`zcash:${ZS_TEST_2}?amount=3768769.02796286&message=`));
  assert.equal(r.payments[0].message, "");
  assert.equal(r.payments[0].zatoshis, 376_876_902_796_286n);
});

test("amounts: the ZIP's valid and invalid forms, and the 21,000,000 ZEC limit", () => {
  const z = (a: string) => ok(parsePaymentRequest(`zcash:${ZS_TEST}?amount=${a}`)).payments[0];
  assert.equal(z("50.00").zatoshis, 5_000_000_000n);
  assert.equal(z("50").zatoshis, 5_000_000_000n);
  assert.equal(z("050").zatoshis, 5_000_000_000n);
  assert.equal(z("0.5").zatoshis, 50_000_000n);
  assert.equal(z("00.500").zatoshis, 50_000_000n);
  assert.equal(z("00.500").amount, "0.5");
  assert.equal(z("20999999.99999999").zatoshis, 2_099_999_999_999_999n);
  assert.equal(z("21000000").zatoshis, 2_100_000_000_000_000n);
  for (const a of ["50,000.00", "50,00", "50.", ".5", "0.123456789", "-1", "123.", "1e3", ""]) bad(`zcash:${ZS_TEST}?amount=${a}`, "bad_amount");
  for (const a of ["21000000.00000001", "9223372036854775808", "18446744073709551624"]) bad(`zcash:${ZS_TEST}?amount=${a}`, "amount_too_large");
});

test("ZIP 321's invalid examples are all refused, each for its reason", () => {
  bad(`zcash:?amount=3491405.05201255&address.1=${ZS_TEST}&amount.1=5740296.87793245`, "missing_address");
  bad(`zcash:?address=${T_TEST}&amount=1&amount.1=2&address.2=${ZS_TEST}`, "missing_address");
  bad(`zcash:?address.0=${ZS_TEST}&amount.0=2`, "bad_index");
  bad(`zcash:?amount=1.234&amount=2.345&address=${T_TEST}`, "duplicate");
  bad(`zcash:?amount.1=1.234&amount.1=2.345&address.1=${T_TEST}`, "duplicate");
  bad(`zcash:${T_TEST}?amount=1%30`, "bad_amount");
  bad(`zcash:${T_TEST}?%61mount=1`, "bad_param_name");
  bad(`zcash:%74${T_TEST.slice(1)}?amount=1`, "bad_address");
  bad(`zcash://${T_TEST}?amount=1`, "authority");
});

test("librustzcash's other refusals: memo to a t-address, index 10000, unknown req- parameter, empty string", () => {
  bad(`zcash:?address=${T_TEST}&amount=123.456&memo=eyAia2V5IjogIlRoaXMgaXMgYSBKU09OLXN0cnVjdHVyZWQgbWVtby4iIH0&address.1=${ZS_TEST}&amount.1=0.789&memo.1=VGhpcyBpcyBhIHVuaWNvZGUgbWVtbyDinKjwn6aE8J-PhvCfjok`, "memo_to_transparent");
  bad(`zcash:?amount.10000=1.23&address.10000=${T_TEST}`, "bad_index");
  bad(`zcash:?address=${T_TEST}&amount=123.45&req-unknown=x`, "unknown_required");
  bad("", "not_a_zcash_uri");
  bad("bitcoin:1BoatSLRHtKNngkdXEeobR76b53LETtpyT", "not_a_zcash_uri");
});

test("Sprout recipients are refused wherever they appear", () => {
  bad(`zcash:${SPROUT}?amount=1&memo=aGk`, "sprout");
  bad(`zcash:?address=${SPROUT}&amount=1`, "sprout");
  bad(`zcash:?address.3=${SPROUT}&amount.3=1`, "sprout");
});

test("all-uppercase Bech32 recipients read the same as lowercase; mixed case is refused", () => {
  const lower = ok(parsePaymentRequest(`zcash:${ZS_TEST}?amount=1&address.1=${TEX}&amount.1=2`));
  const upper = ok(parsePaymentRequest(`zcash:${ZS_TEST.toUpperCase()}?amount=1&address.1=${TEX.toUpperCase()}&amount.1=2`));
  assert.deepEqual(upper.payments.map((p) => p.zatoshis), lower.payments.map((p) => p.zatoshis));
  bad(`zcash:Z${ZS_TEST.slice(1)}?amount=1`, "bad_address");
});

test("memos: base64url without padding, at most 512 bytes, and never to a transparent or TEX address", () => {
  const max = Buffer.alloc(512, 0x61).toString("base64url");
  assert.equal(ok(parsePaymentRequest(`zcash:${ZS_TEST}?memo=${max}`)).payments[0].memo?.length, 512);
  bad(`zcash:${ZS_TEST}?memo=${Buffer.alloc(513, 0x61).toString("base64url")}`, "memo_too_long");
  for (const m of ["aGk=", "a+b", "a/b", "a!b"]) bad(`zcash:${ZS_TEST}?memo=${m}`, "bad_memo");
  bad(`zcash:${TEX}?amount=1&memo=aGk`, "memo_to_transparent");
  bad(`zcash:${T_TEST}?amount=1&memo=aGk`, "memo_to_transparent");
  const binary = ok(parsePaymentRequest(`zcash:${ZS_TEST}?memo=${Buffer.from([0xf6]).toString("base64url")}`)).payments[0];
  assert.equal(binary.memoText, null, "0xF6 is the ZIP 302 empty memo, not text");
});

test("a zero amount to a transparent address is refused (librustzcash); to a shielded one it is allowed", () => {
  bad(`zcash:${T_TEST}?amount=0`, "zero_to_transparent");
  bad(`zcash:${TEX}?amount=0.0`, "zero_to_transparent");
  assert.equal(ok(parsePaymentRequest(`zcash:${ZS_TEST}?amount=0`)).payments[0].zatoshis, 0n);
});

test("label and message are percent-decoded as UTF-8; invalid UTF-8 or a character outside qchar is refused", () => {
  const r = ok(parsePaymentRequest(`zcash:${ZS_TEST}?label=Caf%C3%A9+Bob's&message=a:b@c!$'()*,;~-._`));
  assert.equal(r.payments[0].label, "Café+Bob's", "+ is a literal plus, not a space");
  assert.equal(r.payments[0].message, "a:b@c!$'()*,;~-._");
  bad(`zcash:${ZS_TEST}?message=%C3`, "bad_text");
  bad(`zcash:${ZS_TEST}?message=%G1`, "bad_text");
  bad(`zcash:${ZS_TEST}?message=see/here`, "syntax");
  bad(`zcash:${ZS_TEST}?message=what?`, "syntax");
});

test("unknown parameters without req- are ignored and listed; wrong-case names are flagged, since wallets match names exactly", () => {
  const r = ok(parsePaymentRequest(`zcash:${ZS_TEST}?amount=1&foo=bar&AMOUNT=5`));
  assert.equal(r.payments[0].zatoshis, 100_000_000n);
  assert.deepEqual(r.payments[0].other, [{ name: "foo", value: "bar" }, { name: "AMOUNT", value: "5" }]);
  assert.ok(r.notes.some((n) => n.code === "ignored_param" && n.param === "foo"));
  assert.ok(r.notes.some((n) => n.code === "name_case" && n.param === "AMOUNT"));
});

test("an uppercase scheme is refused with its own reason: librustzcash only reads lowercase zcash:", () => {
  bad(`ZCASH:${ZS_TEST}?amount=1`, "scheme_case");
});

test("req-asset (a Custom Asset payment) is named, and refused like librustzcash does", () => {
  bad(`zcash:${ZS_TEST}?req-asset=AEcnAAAAAAAAAADerb7v3q2-796tvu_erb7v3q2-796tvu_erb7v3q2-7xEiM0RVZneImQCqu8zd7v8AESIzRFVmd4iZqrvM3e7_`, "custom_asset_unsupported");
});

test("parameters must have a name and =, and a query can't have empty items (librustzcash)", () => {
  bad(`zcash:${ZS_TEST}?amount=1&&message=x`, "syntax");
  bad(`zcash:${ZS_TEST}?flag`, "syntax");
  bad(`zcash:${ZS_TEST}?=1`, "bad_param_name");
  bad(`zcash:${ZS_TEST}?1abc=1`, "bad_param_name");
});

test("every problem is reported at once, with the payment index", () => {
  const r = parsePaymentRequest(`zcash:?address.2=${SPROUT}&amount.2=1&amount.5=1.`);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.ok(r.problems.some((p) => p.code === "sprout" && p.index === 2));
  assert.ok(r.problems.some((p) => p.code === "bad_amount" && p.index === 5));
});

const NU8 = ACTIVATION.nu8.main;

test("checkPaymentRequest gives each payment Send Guard's verdict for these funds", () => {
  const r = checkPaymentRequest(`zcash:?address=${UA_FULL}&amount=1&address.1=${ZS1}&amount.1=2&address.2=${T1}&amount.2=0.5`,
    { network: "main", height: NU8 + 10, funds: "transparent" });
  assert.equal(r.request.ok, true);
  assert.deepEqual(r.payments.map((p) => p.verdict.verdict), ["pay", "cannot_pay_from_these_funds", "pay_public"]);
  assert.equal(r.totalZatoshis, 350_000_000n);
  assert.equal(r.payable, false, "one payment can't be made, so the request as a whole can't");
});

test("a Testnet link checked on Mainnet gets wrong_network for each payment", () => {
  const r = checkPaymentRequest(`zcash:${ZS_TEST}?amount=1`, { network: "main", funds: "sapling", height: NU8 + 10 });
  assert.equal(r.payments[0].verdict.verdict, "wrong_network");
  assert.equal(r.payable, false);
});

test("a memo that the chosen receiver can't carry is flagged", () => {
  // From transparent funds a ZIP 316 sender pays the UA's most preferred shielded receiver, which carries the memo.
  const shielded = checkPaymentRequest(`zcash:${UA_FULL}?amount=1&memo=aGk`, { network: "main", height: NU8 + 10, funds: "transparent" });
  assert.equal(shielded.payments[0].memoLost, false);
  // A sender that can't build shielded outputs, opted into the public fallback, pays the transparent receiver: no memo.
  const fallback = checkPaymentRequest(`zcash:${UA_FULL}?amount=1&memo=aGk`,
    { network: "main", height: NU8 + 10, funds: "transparent", sender: { shielded: false, allowPublicFallback: true } });
  assert.equal(fallback.payments[0].verdict.lands, "transparent");
  assert.equal(fallback.payments[0].memoLost, true);
});

test("an invalid link gets no verdicts", () => {
  const r = checkPaymentRequest(`zcash:${T_TEST}?amount=1&memo=aGk`, { network: "test", funds: "transparent" });
  assert.equal(r.request.ok, false);
  assert.deepEqual(r.payments, []);
  assert.equal(r.payable, false);
  assert.equal(r.totalZatoshis, null);
});

test("a total above 21,000,000 ZEC can't be paid even when each amount is in range", () => {
  const r = checkPaymentRequest(`zcash:?address=${UA_FULL}&amount=20000000&address.1=${UA_FULL}&amount.1=2000000`,
    { network: "main", height: NU8 + 10, funds: "ironwood" });
  assert.equal(r.request.ok, true);
  assert.equal(r.totalZatoshis, 2_200_000_000_000_000n);
  assert.equal(r.payable, false);
  assert.ok(r.notes.some((n) => n.code === "total_too_large"));
});

test("zcash:<address>?… is the same request as zcash:?address=<address>&…, and giving both is a duplicate", () => {
  const a = ok(parsePaymentRequest(`zcash:${ZS_TEST}?amount=1&label=x`));
  const b = ok(parsePaymentRequest(`zcash:?label=x&address=${ZS_TEST}&amount=1`));
  assert.deepEqual(a, b, "parameter order doesn't matter either");
  bad(`zcash:${ZS_TEST}?address=${ZS_TEST_2}&amount=1`, "duplicate");
});

test("payment indexes need not be sequential, and payments come back in index order", () => {
  const r = ok(parsePaymentRequest(`zcash:?address.9999=${T_TEST}&amount.9999=1&address.7=${ZS_TEST}&amount.7=2`));
  assert.deepEqual(r.payments.map((p) => p.index), [7, 9999]);
});

test("a broken %-escape is refused for ZIP 321's grammar; invalid UTF-8 is what librustzcash refuses", () => {
  for (const uri of [`zcash:${ZS_TEST}?message=%G1`, `zcash:${ZS_TEST}?foo=%G1`]) {
    const r = parsePaymentRequest(uri);
    assert.equal(r.ok, false);
    if (r.ok) continue;
    const p = r.problems.find((x) => x.code === "bad_text");
    assert.ok(p, uri);
    assert.match(p.message, /ZIP 321/, uri);
    assert.doesNotMatch(p.message, /librustzcash/, `${uri}: librustzcash keeps a broken escape as text`);
  }
  for (const uri of [`zcash:${ZS_TEST}?message=%C3`, `zcash:${ZS_TEST}?foo=%C3`]) {
    const r = parsePaymentRequest(uri);
    assert.equal(r.ok, false);
    if (r.ok) continue;
    const p = r.problems.find((x) => x.code === "bad_text");
    assert.ok(p, uri);
    assert.match(p.message, /librustzcash/, uri);
  }
});
