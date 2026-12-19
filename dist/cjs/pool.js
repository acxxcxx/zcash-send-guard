"use strict";
// Helpers for mining pools: miner usernames, and a per-recipient check before a batched payout, so one unpayable
// address is held back instead of making the wallet refuse the whole batch.
Object.defineProperty(exports, "__esModule", { value: true });
exports.minerAddressFromUsername = minerAddressFromUsername;
exports.checkPayoutBatch = checkPayoutBatch;
const guard_ts_1 = require("./guard.js");
/** A Stratum username is "<address>[.<worker>]": returns the address part, trimmed. */
function minerAddressFromUsername(username) {
    return username.trim().split(".")[0] ?? "";
}
const PAYABLE = new Set(["pay", "pay_public", "pay_two_steps"]);
/**
 * Splits a payout batch (address -> amount, as passed to z_sendmany) into what can be paid from `ctx.funds` at
 * `ctx.height` and what must be held back, with the reason. Amounts are passed through unchanged.
 */
function checkPayoutBatch(batch, ctx) {
    const pay = {};
    const held = [];
    for (const [address, amount] of Object.entries(batch)) {
        const verdict = (0, guard_ts_1.checkRecipient)(address, ctx);
        if (PAYABLE.has(verdict.verdict))
            pay[address] = amount;
        else
            held.push({ address, amount, verdict });
    }
    return { pay, held };
}
