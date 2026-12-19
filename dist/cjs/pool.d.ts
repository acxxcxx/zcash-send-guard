import { type SendContext, type Verdict } from "./guard.ts";
/** A Stratum username is "<address>[.<worker>]": returns the address part, trimmed. */
export declare function minerAddressFromUsername(username: string): string;
export interface HeldPayout {
    address: string;
    amount: number;
    verdict: Verdict;
}
/**
 * Splits a payout batch (address -> amount, as passed to z_sendmany) into what can be paid from `ctx.funds` at
 * `ctx.height` and what must be held back, with the reason. Amounts are passed through unchanged.
 */
export declare function checkPayoutBatch(batch: Record<string, number>, ctx: SendContext): {
    pay: Record<string, number>;
    held: HeldPayout[];
};
