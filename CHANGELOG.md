# Changelog

## 1.0.0 (unreleased)

First public release.

- `checkRecipient(address, context)`: can this Zcash address be paid from these funds at this height, and where will
  the payment land? Ten verdicts, from `pay` to `invalid`, each with the receiver used, the landing pool, the ZIPs that
  decide it, and a plain-language message.
- `whoCanPay(address, context)`: the verdict for each funding pool (transparent, Sapling, Ironwood).
- Rules from ZIPs 211, 213, 219, 248, 273, 316 (Revisions 0 and 2, including expiry metadata), 320, 326 and 2006,
  with the NU5, NU6.3 and NU8 heights for Mainnet and Testnet.
- Sapling and Orchard receiver keys are validated (Jubjub and Pallas, BLAKE2s), with no dependencies.
- Mining pools: `funds: "coinbase"` for block-reward rules, `minerAddressFromUsername` for Stratum usernames, and
  `checkPayoutBatch` to split a payout batch into payable and held recipients.
- Sender capabilities: shielded outputs, ZIP 320, Revision 2 addresses, post-quantum outputs, and the draft ZIP's
  consented public fallback (off by default).
- `vectors/payability.json`: 157 cases with the expected verdict, landing pool, receiver and fallback flag, for any
  implementation in any language.
- A draft ZIP, "Recipient Payability", in `zip/`.
- A command-line tool (`npx zcash-send-guard <address>`) and a browser page (`site/`) that makes no network requests.
- CommonJS and ES module builds; Node.js 18 or later.

The verdict names and the shape of the result follow the draft ZIP. If the ZIP changes them, that will be a new
major version.
