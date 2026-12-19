    ZIP: Unassigned
    Title: Recipient Payability
    Owners: Anirudh Tumuluru <171076114+Anirudh-712@users.noreply.github.com>
    Status: Draft
    Category: Wallet
    Created: 2026-12-19
    License: MIT
    Discussions-To: (to be added)


# Terminology

The key words "MUST", "MUST NOT", "SHOULD", "SHOULD NOT", and "MAY" in this document are to be
interpreted as described in BCP 14 [^BCP14] when, and only when, they appear in all capitals.

The terms "Mainnet" and "Testnet" are to be interpreted as described in § 3.12 ‘Mainnet and
Testnet’. [^protocol-networks]

The terms "Receiver", "Sender", "Producer", "Consumer", "Revision 0" and "Revision 2" are to be
interpreted as described in ZIP 316. [^zip-0316] The terms "*Orchard pool*" and "*Ironwood pool*"
are to be interpreted as described in ZIP 229. [^zip-0229] "TEX Address" is as defined in ZIP 320.
[^zip-0320] "PQ receiver" is the Unified Address receiver with typecode `0x04` defined in ZIP 273.
[^zip-0273]

**Recipient string**: a string that a user gives a Sender as the destination of a payment.

**Funding pool**: the pool from which a payment is funded: transparent, Sapling, or Ironwood. A
payment in the sense of this ZIP is funded from exactly one funding pool.

**Payment height**: the height of the block in which the Sender expects the payment transaction
to be mined.

**Lands public**: a payment *lands public* when its output reveals the amount and the recipient's
output script on chain. Outputs to transparent receivers, TEX Addresses and PQ receivers land
public.


# Abstract

Since NU6.3 and NU8, whether a valid Zcash address can be paid depends on more than the address.
It also depends on the payment height, on the pool the Sender's funds are in, and on what the
Sender can construct. The rules are spread across ZIPs 316, 320, 326, 2006, 219 and 273, and two of
them conflict for Unified Addresses that carry a Sapling receiver.

This ZIP specifies one procedure. It takes a recipient string, a network, a payment height, a
funding pool and a description of the Sender's capabilities, and returns one verdict from a fixed
set, the Receiver chosen, the pool the payment lands in, and whether it lands public. It resolves the
ZIP 316 / ZIP 219 conflict, and it requires that a Sender which can't pay a valid address never
reports that address as invalid.


# Motivation

Users meet four kinds of failure at the moment they paste an address:

1. **A valid address reported as invalid.** Wallets that can't pay TEX addresses tell the user
   "invalid address", and the user throws away a correct exchange deposit address. [^zips-1567]
   The same will happen with `tu` addresses carrying a PQ receiver, with Revision 2 addresses in
   wallets that only read Revision 0, and with Sapling addresses after NU8.
2. **A payment that silently lands public.** After NU8, a Sender holding only Ironwood funds can't
   fund a Sapling output (ZIP 219). [^zip-0219] Given a Revision 0 Unified Address with Sapling
   and transparent receivers, many such Senders will pay the transparent receiver. The address
   looks like any other `u1` address, and nothing tells the user the payment will be public.
3. **An address that is valid but unpayable from these funds.** A Sapling address after NU8 can be
   paid only from Sapling funds. A TEX Address can be paid directly only from transparent funds
   (ZIP 320). [^zip-0320]
4. **An address that has expired.** ZIP 316 Revision 2 lets a Producer set an expiry height or
   time. [^zip-0316-expiry]

Each rule is stated where it was introduced, from the point of view of the change that introduced
it. No document gives a Sender the whole decision. In one case the rules disagree:

* ZIP 316: "The Sender of a payment to a Unified Address MUST use the Receiver of the most
  preferred Receiver Type that it supports from the set." [^zip-0316-priority]
* ZIP 219: "Wallets MUST NOT create transactions that contain one or more Sapling outputs together
  with one or more inputs from outside the *Sapling pool*". [^zip-0219-wallets]

A Sender that supports Sapling, holds only Ironwood funds and is given a Unified Address with
Sapling and P2PKH receivers can't satisfy both rules literally. This ZIP says which rule gives way,
and what the user must be told.

A shared set of verdicts also lets exchanges, swap services, explorers and wallets in any language
give the same answer in the same terms. Machine-readable test vectors let each of them check that
they do.


# Requirements

* For any recipient string and context, the procedure returns exactly one verdict.
* A valid address is never reported as invalid because the Sender can't pay it.
* A Sender never makes a payment that lands public, where the user could expect a shielded payment,
  without first telling the user.
* The procedure needs no network access and no keys.


# Specification

## Inputs

* the recipient string;
* the network, Mainnet or Testnet;
* the payment height $h$. A Sender that can't determine $h$ MUST use a height at or above the
  most recent activation height in this ZIP;
* the current time $t$, if the Sender knows it;
* the funding pool: transparent, Sapling, or Ironwood. Ironwood is not a valid funding pool when $h$
  is below the NU6.3 activation height;
* the Sender's capabilities. Each is either true or false:
  * `tex`: it can pay TEX Addresses as specified in ZIP 320;
  * `twoStepTex`: it can pay a TEX Address from shielded funds using the two-transaction procedure
    of ZIP 320;
  * `revision2`: it can decode Revision 2 Unified Addresses;
  * `pq`: it can create PQ outputs as specified in ZIP 273.

Activation heights are those of NU6.3 (ZIP 258) [^zip-0258] and NU8 (ZIP 280). [^zip-0280] An
upgrade is *active* when $h$ is at or above its activation height on the given network.

## Verdicts

| Verdict | Meaning |
|---|---|
| `pay` | Payable; the payment is shielded. |
| `pay_public` | Payable; the payment lands public. |
| `pay_two_steps` | Payable from shielded funds only in two transactions (ZIP 320); lands public. |
| `cannot_pay_from_these_funds` | The address is valid and current, but can't be paid from this funding pool. |
| `wallet_cannot_pay` | The address is valid, but the Sender lacks a capability needed to pay it. |
| `not_yet_payable` | The address is valid, but its only usable Receiver can't be paid at height $h$. |
| `expired` | The address carries an expiry that has passed. |
| `wrong_network` | The address is valid for a different network. |
| `closed_forever` | The address is a Sprout address. |
| `unsupported_address` | The address carries a MUST-understand Metadata Item the Sender doesn't recognise. |
| `invalid` | The string doesn't decode as a Zcash address. |

Except for `invalid`, every verdict applies to a string that decodes correctly.

With `pay`, `pay_public` and `pay_two_steps`, the procedure also returns the Receiver chosen and the
pool the payment lands in: Ironwood, Orchard, Sapling, transparent, or PQ.

## Procedure

1. Decode the recipient string as specified in the protocol specification, ZIP 316, ZIP 320 and
   ZIP 273. If decoding fails, return `invalid`.
2. If the address is for a different network, return `wrong_network`.
3. **Sprout address**: return `closed_forever`. [^zip-0211]
4. **P2PKH or P2SH address**: return `pay_public`, landing transparent.
5. **TEX Address**:
   * if not `tex`, return `wallet_cannot_pay`;
   * if the funding pool is transparent, return `pay_public`;
   * otherwise, if `twoStepTex`, return `pay_two_steps`, else `cannot_pay_from_these_funds`.
6. **Sapling address**: if NU8 is active and the funding pool is not Sapling, return
   `cannot_pay_from_these_funds`. Otherwise return `pay`, landing in Sapling.
7. **Unified Address**:
   1. If it carries a MUST-understand Metadata Item the Sender doesn't recognise, return
      `unsupported_address`. [^zip-0316-mu]
   2. If it is Revision 2 and not `revision2`, return `wallet_cannot_pay`.
   3. If it carries an Address Expiry Height $E_h$ and $h > E_h$, or an Address Expiry Time $E_t$
      and $t > E_t$, return `expired`. [^zip-0316-expiry]
   4. Consider the Receivers in the priority order of ZIP 316, as extended by ZIP 273: Orchard,
      PQ, Sapling, then transparent. Choose the first Receiver that is *payable in this context*:
      * **Orchard**: always payable. The payment lands in the *Ironwood pool* if NU6.3 is active
        (ZIP 326), [^zip-0326] otherwise in the *Orchard pool*.
      * **PQ**: payable if NU8 is active and `pq`. It lands public.
      * **Sapling**: payable if NU8 is not active, or if the funding pool is Sapling.
      * **P2PKH or P2SH**: always payable. It lands public.
   5. If a Receiver was chosen, return `pay` if the payment is shielded, else `pay_public`. If a
      Receiver earlier in the priority order was skipped, mark the result as a *fallback*.
   6. Otherwise, return the verdict for the first Receiver that was skipped:
      * PQ skipped because NU8 isn't active: `not_yet_payable`;
      * PQ skipped because not `pq`: `wallet_cannot_pay`;
      * Sapling skipped: `cannot_pay_from_these_funds`.

      If the address holds no Receiver the Sender can pay at all, return `wallet_cannot_pay`.

## Resolving ZIP 316 and ZIP 219

For the purpose of the ZIP 316 rule that a Sender "MUST use the Receiver of the most preferred
Receiver Type that it supports", a Sender supports a Receiver Type for a given payment only if it
can fund an output to that Receiver from the chosen funding pool without breaking any other
requirement. After NU8 activation, a Sapling Receiver is therefore supported only when the payment
is funded from the *Sapling pool*.

A Sender that would pay a transparent Receiver of a Unified Address after skipping a Sapling or PQ
Receiver (a fallback that lands public) MUST tell the user, before the payment is made, that the
payment will be public, and SHOULD offer to fund it from a pool that can pay the skipped Receiver,
where the user holds such funds. It MUST NOT make the payment without the user's confirmation.

## User interface

* A Sender MUST NOT describe an address as invalid unless the verdict is `invalid`.
* For `wallet_cannot_pay`, the Sender SHOULD say that the address is valid and that this wallet
  can't pay it yet.
* For `cannot_pay_from_these_funds`, the Sender SHOULD say which funds can pay it, or ask the user
  to request a Unified Address from the recipient.
* For `expired`, the Sender SHOULD suggest that the user ask the recipient for a new address, as
  ZIP 316 already recommends.
* For `pay_public` and `pay_two_steps`, the Sender SHOULD say before the payment that the amount
  and recipient will be visible on chain.
* A Sender MUST NOT replace a TEX Address with its P2PKH form, or a Unified Address with one of its
  Receivers encoded separately, in anything it shows the user. [^zips-1567]
* Verdict names, address prefixes (`u`, `zu`, `tu`, `zs`, `t1`, `t3`, `tex`) and the words "TEX"
  and "Ironwood" SHOULD NOT be translated, so support staff can read screenshots in any language.

## Test vectors

Test vectors are in `payability.json` in the reference implementation. Each case gives a recipient
string, the context and the expected verdict, landing pool, Receiver and fallback flag. Addresses
are taken from zcash-test-vectors where one exists, or built from its Receiver bytes.


# Rationale

**Why the funding pool is an input.** Since NU6.3 and NU8, the pool that funds a payment decides
whether some Receivers can be paid at all. Without the funding pool, no answer about a Sapling
Receiver after NU8 can be right for every Sender.

**Why fallback to transparent is allowed, not forbidden.** Forbidding it would make every Revision 0
Unified Address with Sapling and transparent receivers unpayable from Ironwood funds, and many of
these addresses are still in use, for example as exchange withdrawal destinations saved before
NU8. Allowing it without a warning would break user expectations. Requiring the warning keeps the
payment possible and the user informed.

**Why the PQ Receiver comes before Sapling in the order.** ZIP 273 places it after Orchard, and a
Unified Address carrying a PQ receiver can't also carry Sapling or transparent receivers, so its
position relative to them never affects a decision. It is listed after Orchard for completeness.

**Why `expired` comes before Receiver selection.** An expired address can't be paid whatever its
Receivers, and the user's remedy (ask for a new address) is the same in every case.


# Privacy Implications

The procedure runs locally and needs no network access, so applying it reveals nothing. Its main
privacy effect is the fallback warning: users learn before paying that a payment will be public,
instead of after.


# Open questions

* **Orchard-pool funds as a funding pool.** ZIP 2006 lets Orchard-pool notes leave the pool
  "including across the turnstile into the *Ironwood pool*", and forbids transfers within the
  *Orchard pool* to other addresses. Can a single transaction spend Orchard-pool notes and pay a
  third party's Receiver in the *Ironwood pool*, or must the funds first be migrated (ZIP 318)?
  This draft leaves the *Orchard pool* out of the funding pools until that is settled.
* **PQ receivers in Revision 0 and `zu` addresses.** ZIP 273 says Producers must use the `tu`
  prefix and that the receiver is a transparent Item, so it is excluded from `zu` addresses. This
  draft rejects a PQ receiver in a Revision 0 `u` address as invalid. Should a Consumer instead
  ignore it as an unknown typecode, as a Revision 0 Consumer would?
* **Payment requests.** ZIP 321 payment requests with several recipients may mix verdicts. Should
  a request be payable only when every recipient is payable from the same funding pool?


# Reference implementation

`zcash-send-guard`: TypeScript, no runtime dependencies, MIT. It decodes per ZIPs 316 (Revisions 0
and 2), 320 and 273, and is tested against the zcash-test-vectors for those ZIPs.


# References

[^BCP14]: [Information on BCP 14 — "RFC 2119: Key words for use in RFCs to Indicate Requirement Levels" and "RFC 8174: Ambiguity of Uppercase vs Lowercase in RFC 2119 Key Words"](https://www.rfc-editor.org/info/bcp14)

[^protocol-networks]: [Zcash Protocol Specification, Version 2026.8.0 [NU6.3]. Section 3.12: Mainnet and Testnet](protocol/protocol.pdf#networks)

[^zip-0211]: [ZIP 211: Disabling Addition of New Value to the Sprout Chain Value Pool](zip-0211.rst)

[^zip-0219]: [ZIP 219: Disabling Addition of New Value to the Sapling Chain Value Pool](zip-0219.md)

[^zip-0219-wallets]: [ZIP 219: Requirements for wallets and node software](zip-0219.md#requirements-for-wallets-and-node-software)

[^zip-0229]: [ZIP 229: Version 6 Transaction Format](zip-0229.md)

[^zip-0258]: [ZIP 258: Deployment of the NU6.3 Network Upgrade](zip-0258.md)

[^zip-0273]: [ZIP 273: Post-Quantum Transparent Protocol](zip-0273.md)

[^zip-0280]: [ZIP 280: Deployment of the NU8 Network Upgrade](zip-0280.md)

[^zip-0316]: [ZIP 316: Unified Addresses and Unified Viewing Keys](zip-0316.rst)

[^zip-0316-priority]: [ZIP 316: Encoding of Unified Addresses](zip-0316.rst#encoding-of-unified-addresses)

[^zip-0316-mu]: [ZIP 316: MUST-understand Typecodes](zip-0316.rst#must-understand-typecodes)

[^zip-0316-expiry]: [ZIP 316: Address Expiration Metadata](zip-0316.rst#address-expiration-metadata)

[^zip-0320]: [ZIP 320: Defining an Address Type to which funds can only be sent from Transparent Addresses](zip-0320.rst)

[^zip-0326]: [ZIP 326: NU6.3 Consequences for Wallets — Restrictions on sending](zip-0326.md#restrictions-on-sending)

[^zips-1567]: [zcash/zips issue 1567: Guidance for wallets that meet a TEX address they can't pay](https://github.com/zcash/zips/issues/1567)
