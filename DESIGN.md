# Send Guard: design

## Why

Every Zcash user benefits if the wallet or exchange they already use answers one question correctly before it sends:
**can this address be paid from the money I'm about to spend, and where will the money land?** Since NU6.3 and NU8,
the answer depends on more than the address string. It depends on the chain height, on which pool the sender's
funds are in, and on what the sending software can build. The rules for this are spread across ZIPs 316, 320, 326,
2006, 219 and 273, and no ZIP gives one procedure. Two of them conflict for old unified addresses (below).

Send Guard is:

1. **A ZIP draft, "Recipient Payability".** It defines one procedure and a fixed set of verdicts, so every wallet
   gives the same answer and the same words (`zip/`).
2. **A reference implementation.** It is TypeScript with no runtime dependencies, so exchanges, swap front ends,
   JS wallets and block explorers can embed it without Rust or WASM (`src/`).
3. **Verdict vectors.** These are machine-readable cases that any implementation, including the Rust crates, can be
   checked against (`vectors/`).

It is keyless and read-only. It never sees a key, a balance or a transaction, only an address string, a network,
a height and a description of the sender.

## Goals

- One function: `checkRecipient(address, context)` returns one verdict from a closed set, the pool the payment lands
  in, whether it lands public, and the ZIP rule behind the answer.
- A companion function `whoCanPay(address, context)` returns the verdict for each funding pool (transparent, Sapling,
  Ironwood), for UIs that ask before the user picks funds.
- Decoding is strict per ZIP 316 Revision 0 and Revision 2, ZIP 320 and ZIP 273, and is tested against the official
  zcash-test-vectors.
- A wallet that can't pay an address says "can't pay", not "invalid address" (the ZIP 320 UI point in zips#1567,
  generalised).

## Non-goals

- Building, signing or broadcasting transactions. Holding or seeing keys.
- Choosing which notes to spend, or fees. ZIP 317 is out of scope.
- Orchard-pool funds as a payment source. They can only leave the pool (ZIP 2006). Whether they can pay a third
  party's receiver in the same transaction is listed as an open question in the ZIP, not guessed.
- Ranking wallets. The guard takes the sender's capabilities as input, and readiness lists stay on the NU8 board.

## Anti-goals

- A verdict that says "fine" when the payment will in fact land public. Every public landing is marked `public: true`,
  including the old-UA fallback.
- Network calls. The guard is a pure function, so it can run offline and inside other people's code.

## The gap the ZIP addresses

ZIP 316: a sender MUST use the most preferred receiver type it supports. ZIP 219 (NU8): wallets MUST NOT create
Sapling outputs together with non-Sapling inputs. For a Revision 0 UA with Sapling and P2PKH receivers, paid from
Ironwood funds after NU8, neither ZIP says what the sender does next. librustzcash picks the Sapling receiver and its
builder then fails with `SaplingPoolDeposit`. The guard and the draft say `cannot_pay_from_these_funds`. Whether a
sender may pay the transparent receiver with the user's consent is now a question for ZIP 316's owners
([zcash/zips#1610](https://github.com/zcash/zips/issues/1610)); the library keeps it as an option,
`allowPublicFallback`, off by default and outside the draft. (Earlier drafts proposed a ZIP 316 amendment for this;
on 21 Dec, following review on the forum, it was taken out of the draft and raised as that issue.)

(The first version of this note called it a conflict and defaulted to a public fallback. An independent review on
19 Dec showed that both rules can be met by not paying, and that librustzcash fails rather than falling back.)

## Verdicts

| Verdict | Meaning |
|---|---|
| `pay` | Payable now; lands shielded (Ironwood, Sapling, or a PQ output) |
| `pay_public` | Payable now; lands in a public (transparent or PQ transparent) output |
| `pay_two_steps` | TEX from shielded funds: unshield to an ephemeral t-address, then pay (ZIP 320) |
| `cannot_pay_from_these_funds` | The address is fine, but these funds can't pay it (e.g. zs1 from Ironwood after NU8) |
| `wallet_cannot_pay` | The address is fine, but this sender lacks a needed capability (TEX, Revision 2, PQ outputs) |
| `expired` | The UA carries an expiry height or time that has passed (ZIP 316 Revision 2) |
| `wrong_network` | Valid on another network |
| `unsupported_address` | Carries a MUST-understand metadata item this implementation doesn't know |
| `invalid` | Doesn't decode |

PQ outputs (ZIP 273) are transparent-protocol outputs: value and the script commitment are public. So a PQ
receiver lands `public: true`, with `lands: "pq"`.

## Inputs

```ts
checkRecipient(address: string, ctx: {
  network: "main" | "test";
  height?: number;          // the height of the block the transaction will be mined in; default: latest rules
  time?: number;            // unix seconds, for expiry-time metadata
  funds: "transparent" | "sapling" | "ironwood";
  sender?: { shielded?: boolean; tex?: boolean; revision2?: boolean; pq?: boolean; allowPublicFallback?: boolean };
})
```

Activation heights come from ZIPs 211 (Canopy), 258 (NU6.3) and 280 (NU8).

## Approaches considered

1. **A Rust crate on top of `zcash_address`.** It would reach Rust wallets that already have most of the parsing,
   but not exchanges, JS front ends or explorers. That's where the failures happen today.
2. **A hosted API only.** It's easy to adopt, but it puts a network call and a third party in the send path. That's
   a privacy cost, and Zcash users rightly refuse it.
3. **A ZIP + a dependency-free library + vectors (chosen).** The ZIP gives the answer authority, the library makes it
   one import, and the vectors let the Rust crates prove they agree. A hosted page and API can wrap the library later.

## Left to the builder

The CLI and browser page are thin wrappers. Message wording follows the verdict table and the plain-language rule.
