import { type SendContext } from "./guard.ts";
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
export type AskAgainReason = "verdict changed" | "receiver changed" | "landing pool changed" | "a new transparent address is linked" | "a recipient output was added or removed" | "nothing that needs consent changed";
export interface AskAgain {
    askAgain: boolean;
    /** The first reason found, in the order the rule checks them; the "nothing…" reason when none applies. */
    reason: AskAgainReason;
}
/**
 * Does a rebuild of a payment to `address` need the user's consent again?
 *
 * Compares the payment the user confirmed (`before`) with the one about to be sent (`after`), both
 * paying the same recipient string. Returns the first reason that forces an "ask again", or that
 * nothing that needs consent changed. The recipient string is the same on both sides because a
 * change of recipient is a different payment, not a rebuild of this one.
 */
export declare function shouldAskAgain(address: string, before: Side, after: Side): AskAgain;
