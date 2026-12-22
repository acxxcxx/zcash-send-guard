import type { Network } from "./decode.ts";
/** Consensus branch IDs and the upgrade each names (zcash_protocol 0.12.0 BranchId). */
export declare const BRANCH_IDS: ReadonlyMap<number, string>;
/** The upgrade in effect for a block at `height`, or null when this module can't say. */
export declare function upgradeAt(network: Network, height: number): {
    name: string;
    branchId: number;
    height: number;
} | null;
export interface TxUpgradeCheck {
    /** true: built for the network's current upgrade; false: it will be refused; null: can't tell. */
    ok: boolean | null;
    txUpgrade: string | null;
    networkUpgrade: string | null;
    message: string | null;
}
/**
 * Before sending: is `txHex` built for the upgrade in effect at the next block (`height`)? Catches an outdated app
 * before the node refuses the transaction, including a node or light-wallet server that drops it without an error.
 */
export declare function checkTxUpgrade(txHex: string, ctx: {
    network: Network;
    height: number;
}): TxUpgradeCheck;
export interface SendErrorExplanation {
    /** outdated_app: the node refused a transaction built for another upgrade. unknown: not an error this module knows. */
    code: "outdated_app" | "unknown";
    /** A message for the user, or null when the error isn't recognized (show the raw error then). */
    message: string | null;
    appUpgrade?: string;
    networkUpgrade?: string;
}
/**
 * Turns a node's or light-wallet server's error for a failed send into a plain message. Give the transaction and the
 * height too, and it says which upgrade the app is behind.
 */
export declare function explainSendError(input: {
    error: string;
    txHex?: string;
    network?: Network;
    height?: number;
}): SendErrorExplanation;
