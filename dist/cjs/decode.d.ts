export type Network = "main" | "test";
export type UnifiedPrefix = "u" | "zu" | "tu";
export interface UnifiedItem {
    typecode: number;
    data: Uint8Array;
}
export interface Receivers {
    p2pkh?: Uint8Array;
    p2sh?: Uint8Array;
    sapling?: Uint8Array;
    orchard?: Uint8Array;
    pq?: {
        scheme: number;
        commitment: Uint8Array;
    };
}
export type Decoded = {
    ok: false;
    error: string;
    network?: Network;
    regtest?: true;
} | {
    ok: true;
    kind: "p2pkh" | "p2sh" | "tex";
    network: Network;
    hash: Uint8Array;
} | {
    ok: true;
    kind: "sapling" | "sprout";
    network: Network;
} | {
    ok: true;
    kind: "unified";
    network: Network;
    prefix: UnifiedPrefix;
    revision: 0 | 2;
    items: UnifiedItem[];
    receivers: Receivers;
    expiryHeight?: number;
    expiryTime?: bigint;
    /** Items this decoder doesn't recognise and, per ZIP 316, ignores (unknown receivers, non-MUST-understand metadata). */
    ignoredTypecodes: number[];
    /** MUST-understand metadata this decoder doesn't recognise: the address is unsupported (ZIP 316 Revision 2). */
    unknownMustUnderstand: number[];
};
export declare function decodeRecipient(input: string): Decoded;
/**
 * Encodes a unified address. Items are sorted by typecode unless `keepOrder` is set (for building invalid test cases).
 * Performs no validity checks: decode the result to check it.
 */
export declare function encodeUnified(prefix: UnifiedPrefix, network: Network, items: UnifiedItem[], opts?: {
    keepOrder?: boolean;
}): string;
