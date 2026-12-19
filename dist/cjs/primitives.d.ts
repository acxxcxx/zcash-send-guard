/** Unkeyed BLAKE2b with an `outLen`-byte digest (1–64) and an optional 16-byte personalization. */
export declare function blake2b(msg: Uint8Array, outLen: number, personal?: Uint8Array): Uint8Array;
export declare function sha256(msg: Uint8Array): Uint8Array;
export declare function f4jumble(m: Uint8Array): Uint8Array;
export declare function f4jumbleInv(m: Uint8Array): Uint8Array;
export declare function bech32Decode(s: string): {
    hrp: string;
    bytes: Uint8Array;
    variant: "bech32" | "bech32m";
} | {
    error: string;
};
/** Bech32 (`bech32`) or Bech32m (`bech32m`) encoding of `bytes` under `hrp`, with no length limit. */
export declare function bech32Encode(hrp: string, bytes: Uint8Array, variant: "bech32" | "bech32m"): string;
export declare function base58CheckEncode(payload: Uint8Array): string;
/** The payload of a Base58Check string, or null if a character or the checksum is wrong. */
export declare function base58CheckDecode(s: string): Uint8Array | null;
export declare const hex: (b: Uint8Array) => string;
export declare function unhex(s: string): Uint8Array;
