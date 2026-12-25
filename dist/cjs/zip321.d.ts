import { type SendContext, type Verdict } from "./guard.ts";
export type Zip321Code = "not_a_zcash_uri" | "scheme_case" | "authority" | "syntax" | "bad_param_name" | "bad_index" | "duplicate" | "missing_address" | "bad_address" | "sprout" | "bad_amount" | "amount_too_large" | "zero_to_transparent" | "bad_memo" | "memo_too_long" | "memo_to_transparent" | "bad_text" | "unknown_required" | "custom_asset_unsupported" | "ignored_param" | "name_case" | "no_amount" | "total_too_large";
export interface Zip321Problem {
    code: Zip321Code;
    message: string;
    /** The payment's paramindex; 0 for the payment without one. */
    index?: number;
    param?: string;
}
export interface RequestedPayment {
    /** 0 for the payment with no paramindex (including the address after `zcash:`), else 1 to 9999. */
    index: number;
    address: string;
    /** null when the link leaves the amount to the payer. */
    zatoshis: bigint | null;
    /** The amount in ZEC, without leading or trailing zeros. */
    amount: string | null;
    memo: Uint8Array | null;
    /** The memo as text when it is ZIP 302 text (first byte at most 0xF4, valid UTF-8), trailing zero bytes removed. */
    memoText: string | null;
    label: string | null;
    message: string | null;
    /** Parameters this reader doesn't know and, per ZIP 321, ignores. */
    other: Array<{
        name: string;
        value: string;
    }>;
}
export type PaymentRequest = {
    ok: true;
    payments: RequestedPayment[];
    notes: Zip321Problem[];
} | {
    ok: false;
    problems: Zip321Problem[];
};
/** Reads a ZIP 321 payment request URI. Refuses it, with every problem found, where ZIP 321 or librustzcash would. */
export declare function parsePaymentRequest(uri: string): PaymentRequest;
export interface CheckedPayment {
    payment: RequestedPayment;
    verdict: Verdict;
    /** The link has a memo, but the receiver this payment would go to can't carry one. */
    memoLost: boolean;
}
export interface PaymentRequestCheck {
    request: PaymentRequest;
    payments: CheckedPayment[];
    /** Sum of the amounts given; null when the link is refused. */
    totalZatoshis: bigint | null;
    /** The link is valid, asks for at least one payment, the total is in range, and each payment can be made. */
    payable: boolean;
    notes: Zip321Problem[];
}
/** Reads a payment link and checks each payment it asks for against the sender's funds and context. */
export declare function checkPaymentRequest(uri: string, ctx: SendContext): PaymentRequestCheck;
