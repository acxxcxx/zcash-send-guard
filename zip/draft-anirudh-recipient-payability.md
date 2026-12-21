    ZIP: Unassigned
    Title: Recipient Payability
    Owners: Anirudh Tumuluru <171076114+Anirudh-712@users.noreply.github.com>
    Status: Draft
    Category: Standards / Wallet
    Created: 2026-12-19
    License: MIT


# Terminology

The key words "MUST", "MUST NOT", "SHOULD", "SHOULD NOT", and "MAY" in this document are to be
interpreted as described in BCP 14 [^BCP14] when, and only when, they appear in all capitals.

The terms "Mainnet" and "Testnet" are to be interpreted as described in § 3.12 ‘Mainnet and
Testnet’. [^protocol-networks]

The terms "Receiver", "Sender", "Producer", "Consumer", "Metadata Item", "Revision 0" and
"Revision 2" are to be interpreted as described in ZIP 316. [^zip-0316] The terms "*Orchard pool*"
and "*Ironwood pool*" are to be interpreted as described in ZIP 229. [^zip-0229] "TEX Address" is
as defined in ZIP 320. [^zip-0320] "PQ receiver" is the Unified Address Receiver with typecode
`0x04` defined in ZIP 273, [^zip-0273] whose typecode is provisional until that ZIP reaches
Proposed status.

**Recipient string**: a string that a user gives a Sender as the destination of a payment.

**Funding pool**: the pool that funds a payment: transparent, Sapling, or Ironwood. A payment in
the sense of this ZIP is funded from exactly one funding pool.

**Payment height**: the height $h$ of the block in which the Sender expects the payment
transaction to be mined. The chain height when the Sender builds the transaction is $h - 1$.

**Lands public**: a payment *lands public* when the amount and the recipient's output are visible
on chain. This is the case for outputs to transparent Receivers and TEX Addresses, and for PQ
outputs, which are transparent-protocol outputs. [^zip-0273-privacy]


# Abstract

Since NU6.3 and NU8, whether a valid Zcash address can be paid depends on more than the address.
It also depends on the payment height, on the pool that funds the payment, and on what the Sender
can build. The rules are spread across ZIPs 211, 219, 273, 316, 320 and 326. Together they leave
one case with no payable Receiver that no ZIP addresses: a Unified Address whose most preferred
Receiver can't be funded from the Sender's funds.

This ZIP specifies one procedure. It takes a recipient string, a network, a payment height, a
funding pool and the Sender's capabilities, and returns one verdict from a fixed set, together with
the Receiver chosen, the pool the payment lands in, and whether it lands public. It proposes an
amendment to ZIP 316 for the unaddressed case, and it requires that a Sender never reports a valid
address as invalid because it can't pay it.


# Motivation

Users meet these failures at the moment they paste an address:

1. **A valid address reported as invalid.** Wallets that can't pay TEX addresses tell the user
   "invalid address", and the user throws away a correct exchange deposit address. [^zips-1567]
   The same can happen with `tu` addresses that carry a PQ receiver, with Revision 2 addresses in
   wallets that only read Revision 0, and with Sapling addresses after NU8.
2. **A valid address that fails at build time.** After NU8, a Sender can't fund a Sapling output
   from transparent or Ironwood funds (ZIP 219). [^zip-0219-wallets] ZIP 316 still requires the
   Sender to use the most preferred Receiver it supports. [^zip-0316-priority] For a Revision 0
   Unified Address with Sapling and transparent Receivers, paid from Ironwood funds, the two rules
   together leave no Receiver the Sender may pay. In librustzcash, input selection chooses the
   Sapling Receiver whenever the transaction version has a Sapling bundle, [^librustzcash-select]
   and the transaction builder then refuses with `SaplingPoolDeposit`. [^librustzcash-builder] The
   user sees an error for an address that looks like any other `u1` address and that also carries a
   transparent Receiver. Exchange withdrawal addresses saved before NU8 are of this kind.
3. **An address that is valid but can't be paid from these funds.** A Sapling address after NU8
   can be paid only from Sapling funds, and a Sprout address only from Sprout funds. [^zip-0211] A
   TEX Address is paid directly only from transparent funds, or from shielded funds in two
   transactions. [^zip-0320-senders]
4. **An address that has expired**, or that expires before a transaction sent now would expire.
   [^zip-0316-expiry]

No document gives a Sender the whole decision. A shared set of verdicts also lets exchanges, swap
services, explorers and wallets in any language give the same answer in the same terms, and
machine-readable test vectors let each of them check that they do.


# Privacy Implications

The procedure runs locally and needs no network access or keys, so applying it reveals nothing. Its
privacy effect is on what users are told: they learn before paying whether a payment will land
public. The optional fallback in [Amendment to ZIP 316] makes a public payment possible only with
the user's explicit consent, which is the principle ZIP 315 sets for any information a wallet
reveals. [^zip-0315-consent]


# Requirements

* For any recipient string and context, the procedure returns exactly one verdict.
* A valid address is never reported as invalid because the Sender can't pay it.
* No payment lands public, where the user could expect a shielded payment, without the user's
  explicit consent.
* The procedure needs no network access and no keys.


# Non-requirements

* Choosing which notes to spend, fees, and transaction construction.
* Orchard-pool funds as a funding pool. See [Open issues].
* Payment heights before NU5 activation.


# Specification

## Inputs

* the recipient string;
* the network, Mainnet or Testnet;
* the payment height $h$, at or above the NU5 activation height. A Sender MUST know $h$: it is
  needed for the upgrade rules and the Address Expiry Height rule. An implementation called
  without $h$ returns `cannot_verify_expiry` for an address that carries an Address Expiry Height
  (step 7.3);
* the current time $t$, if the Sender knows it. Without $t$, an address that carries an Address
  Expiry Time gets `cannot_verify_expiry` (step 7.3);
* the Sender's transaction expiry delta $\Delta$: the number of blocks it adds to $h$ to set
  `nExpiryHeight`, a whole number, 0 or more. [^zip-0203] This is the delta the Sender normally
  uses, not one chosen to fit the address: ZIP 316 forbids deriving `nExpiryHeight` from an Address
  Expiry Height, because that would reveal the address's expiry. [^zip-0316-expiry] ZIP 316 also
  requires a non-zero `nExpiryHeight` in a transaction paying an address with an Address Expiry
  Height, so the Sender MUST NOT disable expiry (`nExpiryHeight` = 0) for such a payment; any
  $\Delta \geq 0$ gives a non-zero `nExpiryHeight`. The default delta is 120 blocks since NU7
  (ZIP 203); the test vectors state $\Delta$ for every case where it matters;
* the funding pool: transparent, Sapling, or Ironwood. Ironwood is not a valid funding pool when
  $h$ is below the NU6.3 activation height;
* the Sender's capabilities, each true or false:
  * `shielded`: it can create Sapling and Orchard-protocol outputs;
  * `tex`: it implements ZIP 320, including the two-transaction procedure for shielded funds;
  * `revision2`: it can decode Revision 2 Unified Addresses;
  * `pq`: it can create PQ outputs as specified in ZIP 273.

Activation heights are those of NU5 (ZIP 252), [^zip-0252] NU6.3 (ZIP 258) [^zip-0258] and NU8
(ZIP 280). [^zip-0280] An upgrade is *active* when $h$ is at or above its activation height on the
given network.

## Verdicts

| Verdict | Meaning |
|---|---|
| `pay` | Payable; the payment is shielded. |
| `pay_public` | Payable; the payment lands public. |
| `pay_two_steps` | Payable from shielded funds only in two transactions (ZIP 320); lands public. |
| `cannot_pay_from_these_funds` | The address is valid and current, but can't be paid from this funding pool. |
| `wallet_cannot_pay` | The address is valid, but the Sender lacks a capability needed to pay it. |
| `not_yet_payable` | The address is valid, but its Receiver can't be paid at height $h$. |
| `expired` | The address's expiry has passed, or would pass before the transaction expires. |
| `cannot_verify_expiry` | The address carries an expiry, and $h$ or $t$, needed to check it, is unknown. |
| `wrong_network` | The address is valid for a different network, including Regtest. |
| `unsupported_address` | The address carries a MUST-understand Metadata Item the Sender doesn't recognise. |
| `invalid` | The string doesn't decode as a Zcash address. |

With `pay`, `pay_public` and `pay_two_steps`, the procedure also returns the Receiver chosen and the
pool the payment lands in: Ironwood, Orchard, Sapling, transparent, or PQ.

## Procedure

1. Decode the recipient string as specified in the protocol specification, ZIP 316, ZIP 320 and
   ZIP 273. This includes validating every Sapling and Orchard Receiver's encoding: for Sapling, a
   valid diversifier and a $\mathsf{pk_d}$ in the prime-order subgroup other than the identity
   (§ 5.6.3.1); for Orchard, a $\mathsf{pk_d}$ that decodes and is not the identity (§ 5.6.4.2).
   [^protocol-addresses] ZIP 316 requires Consumers to reject a Unified Address with any Item that
   fails these checks. [^zip-0316-consumers] If decoding fails, return `invalid`.
2. If the address is for a different network, return `wrong_network`.
3. **Sprout address**: return `cannot_pay_from_these_funds`. Since Canopy, only Sprout funds can
   pay it, [^zip-0211] and Sprout is not a funding pool here.
4. **P2PKH or P2SH address**: return `pay_public`, landing transparent.
5. **TEX Address**: if not `tex`, return `wallet_cannot_pay`. If the funding pool is transparent,
   return `pay_public`; otherwise return `pay_two_steps`.
6. **Sapling address**: if not `shielded`, return `wallet_cannot_pay`. If NU8 is active and the
   funding pool is not Sapling, return `cannot_pay_from_these_funds`. Otherwise return `pay`,
   landing in Sapling.
7. **Unified Address**:
   1. If it is Revision 2 and not `revision2`, return `wallet_cannot_pay`. A Sender that can't
      decode Revision 2 can't read the Metadata Items either, so it stops here.
   2. If it carries a MUST-understand Metadata Item the Sender doesn't recognise, return
      `unsupported_address`. [^zip-0316-mu]
   3. If it carries an Address Expiry Height $E_h$: if $h$ is unknown, return
      `cannot_verify_expiry`; return `expired` if $h - 1 > E_h$ (the chain height is above $E_h$),
      or if $h + \Delta > E_h$ (the transaction's `nExpiryHeight` would be above $E_h$, so it MUST
      NOT be sent). If it carries an Address Expiry Time $E_t$: if $t$ is unknown, return
      `cannot_verify_expiry`, because ZIP 316 requires the address to be treated as expired once
      $t > E_t$ and that can't be ruled out; otherwise return `expired` if $t > E_t$.
      [^zip-0316-expiry]
   4. Consider the Receivers in ZIP 316's priority order, with the PQ receiver after Orchard as
      ZIP 273 specifies: [^zip-0273-receiver] Orchard, PQ, Sapling, then transparent. A Unified
      Address with a PQ receiver has no Sapling or transparent Receiver, so the PQ receiver's place
      relative to them never matters. Choose the first Receiver the Sender supports, as follows:
      * **Orchard**: supported if `shielded`. The payment lands in the *Ironwood pool* if NU6.3 is
        active (ZIP 326), [^zip-0326] otherwise in the *Orchard pool*. Return `pay`.
      * **PQ**: if the receiver's (format 0, scheme) pair is not defined at height $h$ (only scheme
        1, Bonsai, is defined, from NU8), return `not_yet_payable`: the transaction would be
        invalid. [^zip-0273-schemes] If not `pq`, return `wallet_cannot_pay`. Otherwise return
        `pay_public`, landing as a PQ output.
      * **Sapling**: supported if `shielded`. If NU8 is not active, or the funding pool is Sapling,
        return `pay`, landing in Sapling. Otherwise return `cannot_pay_from_these_funds`, unless
        the Sender applies [Amendment to ZIP 316].
      * **P2PKH or P2SH**: return `pay_public`, landing transparent. If an Orchard or Sapling
        Receiver was skipped because the Sender is not `shielded`, the result is a *fallback*, as
        ZIP 316 already allows.
   5. If no Receiver is supported, return `wallet_cannot_pay`.

## Re-checking at build time

A verdict holds for one payment height. A Sender that checks an address when it is entered and
builds the transaction later can cross an upgrade in between, and the same address can go from
`pay` landing in Sapling to `cannot_pay_from_these_funds`, or, with [Amendment to ZIP 316], to
`pay_public`.

* A Sender MUST apply the procedure again when it builds the transaction, with the payment height
  of that transaction. It MUST NOT build from a verdict computed earlier.
* If the verdict, the Receiver or the landing pool differs from what the user was shown, the Sender
  MUST show the new result and MUST obtain the user's confirmation again before sending. This
  applies whichever way the change goes: a payment that becomes payable, or lands in a different
  pool, is still not the payment the user confirmed.
* Consent to a public payment (`pay_public`, `pay_two_steps`, or a fallback under [Amendment to ZIP
  316]) applies to the recipient string, the Receiver and the verdict it was given for. A Sender
  MUST NOT apply it to any other.
* A Sender MAY compute, for a verdict at height $h$, the next payment height above $h$ at which the
  verdict could change: the next upgrade activation height, or the first height at which an Address
  Expiry Height comes into reach (step 7.3). This is a scheduling hint only: it says when a re-check
  becomes urgent, and MUST NOT be used to skip the re-check at build time.

Once a transaction is built, its consensus branch ID ties it to the rules on one side of the upgrade,
so a built transaction can't be mined under rules it wasn't built for. The window this section
closes is between the check and the build.

## Amendment to ZIP 316

This ZIP proposes adding the following to the Sender requirements of ZIP 316, after the sentence
"The Sender of a payment to a Unified Address MUST use the Receiver of the most preferred Receiver
Type that it supports from the set.":

> After NU8 activation, if the payment is not funded from the *Sapling pool*, a Sender MUST NOT
> create an output to a Sapling Receiver (ZIP 219). If the most preferred Receiver it supports is
> a Sapling Receiver, the Sender MUST NOT pay it from other funds. It MAY instead pay a transparent
> Receiver of the same Unified Address, but only if it first tells the user that the payment will
> be public and the user explicitly consents to that payment. Otherwise it MUST report that the
> address can't be paid from these funds, and SHOULD suggest paying from Sapling funds or asking
> the recipient for a new Unified Address.

Without the amendment, the verdict in this case is `cannot_pay_from_these_funds`.

## User interface

* A Sender MUST NOT describe an address as invalid unless the verdict is `invalid`.
* For `wallet_cannot_pay`, the Sender SHOULD say that the address is valid and that this wallet
  can't pay it yet.
* For `cannot_pay_from_these_funds`, the Sender SHOULD say which funds can pay the address, or
  suggest asking the recipient for a Unified Address.
* For `expired`, the Sender SHOULD suggest asking the recipient for a new address, as ZIP 316
  already recommends.
* For `pay_public` and `pay_two_steps`, the Sender SHOULD say before the payment that the amount
  and the recipient's output will be visible on chain.
* The guidance for TEX Addresses proposed in zips#1567 and zips#1568 is a special case of these
  rules. [^zips-1567] [^zips-1568]
* Verdict names, address prefixes (`u`, `zu`, `tu`, `zs`, `t1`, `t3`, `tex`) and the words "TEX"
  and "Ironwood" SHOULD NOT be translated, so support staff can read screenshots in any language.

## Test vectors

Test vectors are in `vectors/payability.json` in the reference implementation. Each case gives a
recipient string, the context and the expected verdict, landing pool, Receiver and fallback flag.
Addresses are taken from zcash-test-vectors where one exists, or built from their Receiver bytes.
Every address with a Sapling Receiver is tested at $H - 1$, $H$ and $H + 1$ around the NU6.3 and NU8
activation heights $H$, from every funding pool, where an off-by-one would turn a correct refusal
into a privacy downgrade. The same is done on Testnet at Testnet's activation heights, to catch an
implementation that uses Mainnet heights on Testnet or swaps the two tables. Every case whose
address carries an Address Expiry Height states $\Delta$, and the expiry boundary is tested with
two deltas; cases with no $h$ or no $t$ check `cannot_verify_expiry`. Each case also gives the next
height at which its verdict could change, where there is one.


# Rationale

**Why the funding pool is an input.** Since NU6.3 and NU8, the pool that funds a payment decides
whether some Receivers can be paid at all. Without it, no answer about a Sapling Receiver after NU8
is right for every Sender.

**Why the default is `cannot_pay_from_these_funds`, not a fallback.** ZIP 316 forbids skipping a
supported Receiver, and Revision 2 exists in part because Senders falling back to transparent
Receivers was a privacy risk. [^zip-0316-rev2] The amendment makes the fallback possible only with
the user's consent, so the payment can still be made without a hidden loss of privacy.

**Why a PQ receiver in a Revision 0 address is accepted.** ZIP 273 forbids Producers from putting
it there, but places no rule on Consumers, [^zip-0273-receiver] and librustzcash accepts it when
decoding. [^librustzcash-pq-r0] This ZIP follows the Consumer behaviour.

**Why re-check at build time instead of trusting an expiry.** A cached verdict with an expiry
invites a wallet to trust the expiry and never notice that its own view of the height or branch was
wrong. The check is cheap next to building and broadcasting a transaction, so the rule is to run it
again every time; the next-change height is allowed only as a hint. Asking again in both directions
keeps the rule symmetric, which is simpler for implementers than an exception for changes that look
like good news.

**Why a separate verdict when the expiry can't be checked.** Without $h$ or $t$ the address may
still be current; the remedy is a synced height or a clock, not a different wallet or a new address.
`wallet_cannot_pay` would send users to update their wallet, and `expired` would send them to ask
for a new address, so neither fits. A separate verdict also lets every implementation share the
fail-closed test vectors.

**Clock error (non-normative).** Step 7.3 compares $t$ with $E_t$ exactly, as ZIP 316 does. A
Sender's clock can be wrong, and a transaction is mined some time after it is built. A Sender may
therefore treat an address as expired somewhat before $E_t$, but never after it: a slow clock that
pays after $E_t$ sends funds to an address the recipient may have stopped watching, while a fast
clock only refuses early. One reasonable margin is the transaction's own expiry window, $\Delta$
blocks (about 50 minutes at the default of 120 blocks and 25-second block spacing), since a
transaction can wait that long to be mined. The exact margin is left to wallets.

**Why expiry comes before Receiver selection.** An expired address can't be paid whatever its
Receivers, and the user's remedy (ask for a new address) is the same in every case.

**Interaction with closing pools to note creation.** The draft in zips#1582 would close the
*Sapling pool* to note creation at a future height. [^zips-1582] From that height, step 6 and the
Sapling case of step 7 would return `cannot_pay_from_these_funds` for every funding pool. This ZIP
would add that height to its inputs if that proposal is adopted.


# Reference implementation

`zcash-send-guard`: TypeScript with no runtime dependencies, MIT licensed. It decodes as specified
in ZIPs 316 (Revisions 0 and 2), 320 and 273, validates Sapling and Orchard Receiver keys, and is
tested against the zcash-test-vectors for those ZIPs.


# Open issues

* **Orchard-pool funds as a funding pool.** ZIP 2006 lets Orchard-pool notes leave the pool
  "including across the turnstile into the *Ironwood pool*", and forbids transfers to other
  addresses within the *Orchard pool*. [^zip-2006] Can a single transaction spend Orchard-pool notes
  and pay a third party's Receiver in the *Ironwood pool*, or must the funds first be migrated
  (ZIP 318)?
* **Payment requests.** ZIP 321 payment requests with several recipients may mix verdicts. Should a
  request be payable only when every recipient is payable from the same funding pool?
* **Coinbase as a funding source.** The reference implementation also answers for block rewards (ZIPs 213, 219,
  248). It treats a TEX Address as not payable by a coinbase, because ZIP 320 requires that only funds from
  transparent inputs be sent to it. Should this ZIP cover the coinbase case normatively, given that ZIP 219 already
  asks block template software to reject Sapling-only miner addresses?
* **Where the amendment belongs.** It could be made directly to ZIP 316, which ZIP 280 lists as
  updated for NU8, [^zip-0280] rather than proposed here.


# Acknowledgements

Thanks to anggadzatma, whose review on the Zcash Community Forum led to the section on re-checking at
build time, consent bound to the Receiver, and the test vectors around activation heights; and to
acxxcxx, whose review led to the order of steps 7.1 and 7.2, failing closed without the current
time, the note on $\Delta$, and the Testnet vectors.


# References

[^BCP14]: [Information on BCP 14 — "RFC 2119: Key words for use in RFCs to Indicate Requirement Levels" and "RFC 8174: Ambiguity of Uppercase vs Lowercase in RFC 2119 Key Words"](https://www.rfc-editor.org/info/bcp14)

[^protocol-networks]: [Zcash Protocol Specification, Version 2026.8.0 [NU6.3]. Section 3.12: Mainnet and Testnet](protocol/protocol.pdf#networks)

[^protocol-addresses]: [Zcash Protocol Specification, Version 2026.8.0 [NU6.3]. Section 5.6.3.1: Sapling Payment Addresses, and Section 5.6.4.2: Orchard Raw Payment Addresses](protocol/protocol.pdf#saplingpaymentaddrencoding)

[^zip-0203]: [ZIP 203: Transaction Expiry](zip-0203.rst)

[^zip-0211]: [ZIP 211: Disabling Addition of New Value to the Sprout Chain Value Pool](zip-0211.rst)

[^zip-0219-wallets]: [ZIP 219: Disabling Addition of New Value to the Sapling Chain Value Pool — Requirements for wallets and node software](zip-0219.md#requirementsforwalletsandnodesoftware)

[^zip-0229]: [ZIP 229: Version 6 Transaction Format](zip-0229.md)

[^zip-0252]: [ZIP 252: Deployment of the NU5 Network Upgrade](zip-0252.rst)

[^zip-0258]: [ZIP 258: Deployment of the NU6.3 Network Upgrade](zip-0258.md)

[^zip-0273]: [ZIP 273: Post-Quantum Transparent Protocol](zip-0273.md)

[^zip-0273-privacy]: [ZIP 273: Post-Quantum Transparent Protocol — Privacy Implications](zip-0273.md#privacyimplications)

[^zip-0273-receiver]: [ZIP 273: Post-Quantum Transparent Protocol — Unified Address receiver](zip-0273.md#unifiedaddressreceiver)

[^zip-0273-schemes]: [ZIP 273: Post-Quantum Transparent Protocol — "One format and one scheme are defined: format 0 with scheme 1, Bonsai."](zip-0273.md)

[^zip-0280]: [ZIP 280: Deployment of the NU8 Network Upgrade](zip-0280.md)

[^zip-0315-consent]: [ZIP 315: Best Practices for Wallet Implementations — User consent](zip-0315.rst#user-consent)

[^zip-0316]: [ZIP 316: Unified Addresses and Unified Viewing Keys](zip-0316.rst)

[^zip-0316-priority]: [ZIP 316: Unified Addresses and Unified Viewing Keys — Encoding of Unified Addresses](zip-0316.rst#encoding-of-unified-addresses)

[^zip-0316-consumers]: [ZIP 316: Unified Addresses and Unified Viewing Keys — Requirements for both Unified Addresses and Unified Viewing Keys](zip-0316.rst#requirements-for-both-unified-addresses-and-unified-viewing-keys)

[^zip-0316-mu]: [ZIP 316: Unified Addresses and Unified Viewing Keys — MUST-understand Typecodes](zip-0316.rst#must-understand-typecodes)

[^zip-0316-expiry]: [ZIP 316: Unified Addresses and Unified Viewing Keys — Address Expiration Metadata](zip-0316.rst#address-expiration-metadata)

[^zip-0316-rev2]: [ZIP 316: Unified Addresses and Unified Viewing Keys — Revision 2 rationale on transparent fallback](zip-0316.rst#revisions)

[^zip-0320]: [ZIP 320: Defining an Address Type to which funds can only be sent from Transparent Addresses](zip-0320.rst)

[^zip-0320-senders]: [ZIP 320 — Design considerations for Senders](zip-0320.rst#design-considerations-for-senders)

[^zip-0326]: [ZIP 326: NU6.3 Consequences for Wallets — Restrictions on sending](zip-0326.md#restrictionsonsending)

[^zip-2006]: [ZIP 2006: Restricting Transfers into the Orchard Pool](zip-2006.md)

[^zips-1567]: [zcash/zips issue 1567: Guidance for wallets that meet a TEX address they can't pay](https://github.com/zcash/zips/issues/1567)

[^zips-1568]: [zcash/zips pull request 1568: Add design considerations for user interfaces (ZIP 320)](https://github.com/zcash/zips/pull/1568)

[^zips-1582]: [zcash/zips pull request 1582: Draft ZIP: Closing the Sapling and Orchard Pools to Note Creation](https://github.com/zcash/zips/pull/1582)

[^librustzcash-select]: [librustzcash, zcash_client_backend/src/data_api/wallet/input_selection.rs, at commit f6d0b0d](https://github.com/zcash/librustzcash/blob/f6d0b0d/zcash_client_backend/src/data_api/wallet/input_selection.rs)

[^librustzcash-builder]: [librustzcash, zcash_primitives/src/transaction/builder.rs, `Error::SaplingPoolDeposit`, at commit f6d0b0d](https://github.com/zcash/librustzcash/blob/f6d0b0d/zcash_primitives/src/transaction/builder.rs)

[^librustzcash-pq-r0]: [librustzcash, components/zcash_address/src/kind/unified.rs, `is_permitted_data_typecode`, at commit f6d0b0d](https://github.com/zcash/librustzcash/blob/f6d0b0d/components/zcash_address/src/kind/unified.rs)
