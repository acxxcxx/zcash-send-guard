// Build-time re-check for recipient payability (draft ZIP "Recipient Payability", section
// "Re-checking at build time"). A Sender re-runs checkRecipient when it builds the transaction;
// this decides whether the difference from what the user confirmed needs their consent again
// ("ask again"), or only a silent re-check.
//
// The rule, as agreed on the Zcash Community Forum (topic 60330, posts #22–#27):
//   Ask again when what the payment reveals changes — the verdict, the Receiver, or the landing
//   pool (the draft's current rule) — or when the rebuild links more of the user's history: a
//   transparent input from, or change to, an address the user hadn't already agreed to, or a
//   recipient-facing output added or removed. A lower or higher fee, extra change outputs that name
//   no new transparent address, and reshuffling UTXOs among addresses already in the payment reveal
//   nothing more, so a re-check is enough.
//
// Only the privacy consent is decided here. Confirming a higher fee is a separate cost step that
// lives outside this function: "the fee never asks again" does not mean "the fee is never confirmed".
//
// The fee, count and transparent-address rules are ahead of the written draft (they are being
// moved into a ZIP 315 issue); vectors/rebuild.json freezes the rule so any implementation can be
// checked against it, the same way vectors/payability.json does for checkRecipient.

import { checkRecipient, type SendContext } from "./guard.ts";

/**
 * The transaction facts a rebuild can change that bear on consent. Counts are split into the
 * recipient's outputs and the sender's own change, because only the former reveals more about the
 * recipient.
 */
export interface Build {
  /** Transparent input addresses whose UTXOs are spent. A new entry links more of the user's history. */
  tIn: string[];
  /** Outputs paying the recipient. */
  recipientOutputs: number;
  /** The sender's own change outputs, shielded and transparent. The count alone never asks again. */
  changeOutputs: number;
  /** Transparent addresses that change is sent to; empty when all change is shielded. A new entry links more of the user's history. */
  tChange: string[];
  /** The fee in zatoshi. Never a reason to ask again here; confirming a higher cost is the caller's separate step. */
  fee: number;
}

/** One side of a rebuild: the payability inputs (context) and the transaction facts. */
export interface Side {
  context: SendContext;
  build: Build;
}

export type AskAgainReason =
  | "verdict changed"
  | "receiver changed"
  | "landing pool changed"
  | "a new transparent address is linked"
  | "a recipient output was added or removed"
  | "nothing that needs consent changed";

export interface AskAgain {
  askAgain: boolean;
  /** The first reason found, in the order the rule checks them; the "nothing…" reason when none applies. */
  reason: AskAgainReason;
}

/** The parts of the verdict consent is bound to (draft ZIP: the verdict, the Receiver, the landing pool). */
function confirmed(address: string, ctx: SendContext) {
  const v = checkRecipient(address, ctx);
  return { verdict: v.verdict, receiver: v.receiver ?? null, lands: v.lands ?? null };
}

/**
 * Does a rebuild of a payment to `address` need the user's consent again?
 *
 * Compares the payment the user confirmed (`before`) with the one about to be sent (`after`), both
 * paying the same recipient string. Returns the first reason that forces an "ask again", or that
 * nothing that needs consent changed. The recipient string is the same on both sides because a
 * change of recipient is a different payment, not a rebuild of this one.
 */
export function shouldAskAgain(address: string, before: Side, after: Side): AskAgain {
  const b = confirmed(address, before.context);
  const a = confirmed(address, after.context);

  if (a.verdict !== b.verdict) return { askAgain: true, reason: "verdict changed" };
  if (a.receiver !== b.receiver) return { askAgain: true, reason: "receiver changed" };
  if (a.lands !== b.lands) return { askAgain: true, reason: "landing pool changed" };

  // An address is already agreed to if the confirmed payment showed it on either side.
  const alreadyAgreed = new Set([...before.build.tIn, ...before.build.tChange]);
  if ([...after.build.tIn, ...after.build.tChange].some((addr) => !alreadyAgreed.has(addr))) {
    return { askAgain: true, reason: "a new transparent address is linked" };
  }

  if (after.build.recipientOutputs !== before.build.recipientOutputs) {
    return { askAgain: true, reason: "a recipient output was added or removed" };
  }

  // A higher or lower fee, extra change outputs, and reshuffling UTXOs among addresses already in
  // the payment reveal nothing more: a re-check is enough, no new consent. The caller still confirms
  // a higher fee as a cost.
  return { askAgain: false, reason: "nothing that needs consent changed" };
}
