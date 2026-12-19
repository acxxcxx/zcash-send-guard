# zcash-send-guard

**Can this Zcash address be paid from the money I'm about to spend, and where will the payment land?**

Since NU6.3 and NU8, a valid Zcash address isn't always payable. The answer depends on the address, the chain height,
the pool your funds are in, and what your wallet can build:

- a Sapling `zs1` address can only be paid from Sapling funds since NU8;
- an older `u1` address with Sapling and transparent receivers, paid from Ironwood funds after NU8, **lands public**;
- a TEX address is paid directly only from transparent funds, or in two steps from shielded funds;
- a `tu` address with only a post-quantum receiver needs a wallet that can write post-quantum outputs;
- a Revision 2 address can carry an expiry height or time.

These rules live in six different ZIPs (316, 320, 326, 2006, 219, 273). `zcash-send-guard` puts them in one function,
with no dependencies, no network calls and no keys.

```ts
import { checkRecipient, whoCanPay } from "zcash-send-guard";

checkRecipient("u1l8xunezsvhq8fgzfl7404m450nwnd76zshscn6nfys7vyz2ywyh4cc5daaq0c7q2su5lqfh23sp7fkf3kt27ve5948mzpfdvckzaect2jtte308mkwlycj2u0eac077wu70vqcetkxf", {
  network: "main",
  height: 3_690_000,
  funds: "ironwood",
});
// {
//   verdict: "pay_public", lands: "transparent", receiver: "p2pkh", public: true, memo: false, fallback: true,
//   rule: "ZIP 219, ZIP 316, draft ZIP Recipient Payability",
//   message: "The payment will go to this address's transparent receiver and will be public. Its Sapling receiver
//             can't be paid from shielded (Ironwood) funds by this wallet, so only the transparent receiver is left."
// }
```

That address is the first ZIP 316 test vector in zcash-test-vectors.

## Verdicts

| Verdict | Meaning |
|---|---|
| `pay` | Payable; the payment is shielded |
| `pay_public` | Payable; the amount and recipient are visible on chain |
| `pay_two_steps` | TEX from shielded funds: two transactions (ZIP 320) |
| `cannot_pay_from_these_funds` | Valid address, but not payable from this pool |
| `wallet_cannot_pay` | Valid address, but this wallet lacks a needed feature |
| `not_yet_payable` | Valid address, but its receiver isn't payable at this height |
| `expired` | The address's expiry height or time has passed |
| `wrong_network` | A Mainnet address on Testnet, or the reverse |
| `closed_forever` | A Sprout address |
| `unsupported_address` | Carries a MUST-understand rule this software doesn't know |
| `invalid` | Not a Zcash address |

A wallet that can't pay an address should never call it "invalid". Only `invalid` means invalid.

## Context

```ts
interface SendContext {
  network: "main" | "test";
  height?: number;        // block the payment will be mined in; omitted = latest rules
  time?: number;          // unix seconds, for expiry times
  funds: "transparent" | "sapling" | "ironwood";
  sender?: { tex?: boolean; twoStepTex?: boolean; revision2?: boolean; pq?: boolean }; // all default to true
}
```

`whoCanPay(address, context)` returns the verdict for each funding pool, so an interface can show it before the user
picks which funds to spend.

## CLI

```
node src/cli.ts <address> [--network main|test] [--height N] [--funds transparent|sapling|ironwood] [--json]
```

## The ZIP

[`zip/draft-anirudh-recipient-payability.md`](zip/draft-anirudh-recipient-payability.md) is a draft ZIP that specifies
the procedure, the verdicts, and the user-interface rules. It also settles a conflict between ZIP 316 (pay the most
preferred receiver you support) and ZIP 219 (no Sapling outputs from non-Sapling funds after NU8). The draft hasn't
been submitted, and it has no ZIP number. ZIP numbers are assigned by the ZIP Editors.

## Vectors

[`vectors/payability.json`](vectors/payability.json) holds the expected verdict, landing pool, receiver and fallback
flag for each case. Addresses come from zcash-test-vectors where one exists, or are built from its receiver bytes.
Any implementation in any language can be checked against it.

## Tests

```
node --test test/*.test.ts     # Node 22.18+ (runs the TypeScript directly)
```

Decoding is checked against zcash-test-vectors: all 60 ZIP 316 Revision 2 vectors and the Revision 0 vectors, which
are re-encoded byte for byte, plus the ZIP 320 vectors and the ZIP 333 post-quantum receivers. The fixtures were taken
from zcash-test-vectors master `6a87933`.

## Limits

- Orchard-pool funds aren't a funding pool here yet. See "Open questions" in the draft ZIP.
- Regtest addresses aren't supported.
- This library checks addresses. It doesn't build, sign or send transactions.

MIT licence.
