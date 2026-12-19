// Recipient payability: can this address be paid from these funds, by this sender, at this height, and where does
// the payment land? One procedure over ZIPs 316, 320, 326, 2006, 219 and 273 (see zip/draft-recipient-payability.md).

import { decodeRecipient, type Network } from "./decode.ts";

export type Funds = "transparent" | "sapling" | "ironwood";
export type Lands = "ironwood" | "orchard" | "sapling" | "transparent" | "pq";
export type ReceiverKind = "orchard" | "pq" | "sapling" | "p2pkh" | "p2sh" | "tex";

export type VerdictCode =
  | "pay"
  | "pay_public"
  | "pay_two_steps"
  | "cannot_pay_from_these_funds"
  | "wallet_cannot_pay"
  | "not_yet_payable"
  | "expired"
  | "wrong_network"
  | "closed_forever"
  | "unsupported_address"
  | "invalid";

export interface SenderCapabilities {
  /** Can pay TEX addresses (ZIP 320). Default true. */
  tex?: boolean;
  /** Can pay shielded funds to TEX in two transactions via an ephemeral address (ZIP 320). Default true. */
  twoStepTex?: boolean;
  /** Reads ZIP 316 Revision 2 (`zu`/`tu`) addresses. Default true. */
  revision2?: boolean;
  /** Can write post-quantum transparent outputs (ZIP 273). Default true. */
  pq?: boolean;
}

export interface SendContext {
  network: Network;
  /** Height of the block the transaction is expected to be mined in. Omitted: the latest rules apply. */
  height?: number;
  /** Current Unix time in seconds, for address expiry times. Omitted: expiry times are not checked. */
  time?: number;
  funds: Funds;
  sender?: SenderCapabilities;
}

export interface Verdict {
  verdict: VerdictCode;
  lands?: Lands;
  receiver?: ReceiverKind;
  /** The amount and the recipient's output are visible on chain. */
  public?: boolean;
  /** The payment can carry a memo. */
  memo?: boolean;
  /** A more private receiver in the unified address was skipped because these funds or this sender can't pay it. */
  fallback?: boolean;
  /** The ZIP rule(s) behind the verdict. */
  rule: string;
  /** One or two plain sentences for the user. */
  message: string;
  expiryHeight?: number;
  expiryTime?: number;
}

/** Activation heights: Canopy (ZIP 251), NU6.3 (ZIP 258), NU8 (ZIP 280). */
export const ACTIVATION = {
  canopy: { main: 1_046_400, test: 1_028_500 },
  nu6_3: { main: 3_428_143, test: 4_134_000 },
  nu8: { main: 3_685_000, test: 4_726_000 },
} as const;

const active = (up: keyof typeof ACTIVATION, ctx: SendContext): boolean => ctx.height === undefined || ctx.height >= ACTIVATION[up][ctx.network];

const FUNDS_NAME: Record<Funds, string> = { transparent: "transparent", sapling: "Sapling", ironwood: "shielded (Ironwood)" };

export function checkRecipient(address: string, ctx: SendContext): Verdict {
  if (ctx.funds === "ironwood" && !active("nu6_3", ctx)) throw new RangeError("Ironwood funds can't exist before NU6.3 (ZIP 258)");
  const caps = { tex: true, twoStepTex: true, revision2: true, pq: true, ...ctx.sender };
  const d = decodeRecipient(address);
  if (!d.ok) {
    return { verdict: "invalid", rule: "ZIP 316, ZIP 320, protocol §5.6", message: `This isn't a valid Zcash address. Check that it was copied in full. (Detail: ${d.error}.)` };
  }
  if (d.network !== ctx.network) {
    const other = d.network === "main" ? "Mainnet" : "Testnet";
    return { verdict: "wrong_network", rule: "protocol §5.6", message: `This is a ${other} address. It can't be paid on this network.` };
  }

  switch (d.kind) {
    case "sprout":
      return { verdict: "closed_forever", rule: "ZIP 211", message: "This is a Sprout address. Sprout has taken no new funds since Canopy, so it can't be paid. Ask the recipient for a current address." };
    case "p2pkh":
    case "p2sh":
      return { verdict: "pay_public", lands: "transparent", receiver: d.kind, public: true, memo: false, fallback: false, rule: "protocol §5.6.1", message: "This is a transparent address: the payment and the amount will be public." };
    case "tex":
      if (!caps.tex) return { verdict: "wallet_cannot_pay", receiver: "tex", rule: "ZIP 320", message: "This is a valid TEX address, but this wallet can't pay TEX addresses yet. Pay it from a wallet that supports TEX, or ask the recipient for another address." };
      if (ctx.funds === "transparent") {
        return { verdict: "pay_public", lands: "transparent", receiver: "tex", public: true, memo: false, fallback: false, rule: "ZIP 320", message: "This is a TEX address. It is paid from transparent funds, so the payment will be public." };
      }
      if (!caps.twoStepTex) {
        return { verdict: "cannot_pay_from_these_funds", receiver: "tex", rule: "ZIP 320", message: `This TEX address can only be paid from transparent funds, and this wallet can't move ${FUNDS_NAME[ctx.funds]} funds there first.` };
      }
      return { verdict: "pay_two_steps", lands: "transparent", receiver: "tex", public: true, memo: false, fallback: false, rule: "ZIP 320", message: "This is a TEX address. The wallet first moves the amount to a new transparent address of yours, then pays from it. Both steps are public." };
    case "sapling":
      if (active("nu8", ctx) && ctx.funds !== "sapling") {
        return { verdict: "cannot_pay_from_these_funds", receiver: "sapling", rule: "ZIP 219", message: "Since NU8, a Sapling address can only be paid from Sapling funds. Ask the recipient for a unified address." };
      }
      return { verdict: "pay", lands: "sapling", receiver: "sapling", public: false, memo: true, fallback: false, rule: active("nu8", ctx) ? "ZIP 219" : "protocol §5.6.3", message: "This is a Sapling address; the payment will be shielded." };
    case "unified":
      break;
  }

  // Unified addresses.
  if (d.unknownMustUnderstand.length > 0) {
    return { verdict: "unsupported_address", rule: "ZIP 316 Revision 2", message: "This address carries a rule this software doesn't know, so it must not be paid. Update the software, or ask the recipient for another address." };
  }
  if (d.revision === 2 && !caps.revision2) {
    return { verdict: "wallet_cannot_pay", rule: "ZIP 316 Revision 2", message: "This is a valid new-style unified address, but this wallet can't read it yet." };
  }
  const expiry: Pick<Verdict, "expiryHeight" | "expiryTime"> = {};
  if (d.expiryHeight !== undefined) expiry.expiryHeight = d.expiryHeight;
  if (d.expiryTime !== undefined) expiry.expiryTime = Number(d.expiryTime);
  const heightExpired = d.expiryHeight !== undefined && ctx.height !== undefined && ctx.height > d.expiryHeight;
  const timeExpired = d.expiryTime !== undefined && ctx.time !== undefined && BigInt(Math.floor(ctx.time)) > d.expiryTime;
  if (heightExpired || timeExpired) {
    return { verdict: "expired", ...expiry, rule: "ZIP 316 Revision 2", message: "This address has expired. Ask the recipient for a new address." };
  }

  const r = d.receivers;
  const skipped: string[] = [];
  let blocked: Verdict | undefined;

  // Priority list (ZIP 316, ZIP 273): Orchard, PQ, Sapling, transparent.
  if (r.orchard) {
    const ironwood = active("nu6_3", ctx);
    return { verdict: "pay", lands: ironwood ? "ironwood" : "orchard", receiver: "orchard", public: false, memo: true, fallback: false, ...expiry, rule: ironwood ? "ZIP 316, ZIP 326" : "ZIP 316", message: "The payment will be shielded." };
  }
  if (r.pq) {
    if (!active("nu8", ctx)) {
      blocked = { verdict: "not_yet_payable", receiver: "pq", ...expiry, rule: "ZIP 273, ZIP 280", message: "This post-quantum address can be paid only once NU8 is active." };
    } else if (!caps.pq) {
      blocked = { verdict: "wallet_cannot_pay", receiver: "pq", ...expiry, rule: "ZIP 273", message: "This is a valid post-quantum address, but this wallet can't pay post-quantum addresses yet." };
    } else {
      return { verdict: "pay_public", lands: "pq", receiver: "pq", public: true, memo: false, fallback: false, ...expiry, rule: "ZIP 273", message: "This is a post-quantum transparent address: the payment and the amount will be public." };
    }
    skipped.push("post-quantum");
  }
  if (r.sapling) {
    if (!active("nu8", ctx) || ctx.funds === "sapling") {
      return { verdict: "pay", lands: "sapling", receiver: "sapling", public: false, memo: true, fallback: skipped.length > 0, ...expiry, rule: "ZIP 316", message: "The payment will be shielded (Sapling)." };
    }
    blocked ??= { verdict: "cannot_pay_from_these_funds", receiver: "sapling", ...expiry, rule: "ZIP 219, ZIP 316", message: "Since NU8, this address's Sapling receiver can only be paid from Sapling funds, and it has no other receiver these funds can pay. Ask the recipient for a new unified address." };
    skipped.push("Sapling");
  }
  const transparent = r.p2pkh ? "p2pkh" : r.p2sh ? "p2sh" : undefined;
  if (transparent) {
    const why = skipped.length ? ` Its ${skipped.join(" and ")} receiver can't be paid from ${FUNDS_NAME[ctx.funds]} funds by this wallet, so only the transparent receiver is left.` : "";
    return {
      verdict: "pay_public",
      lands: "transparent",
      receiver: transparent,
      public: true,
      memo: false,
      fallback: skipped.length > 0,
      ...expiry,
      rule: skipped.includes("Sapling") ? "ZIP 219, ZIP 316, draft ZIP Recipient Payability" : "ZIP 316",
      message: `The payment will go to this address's transparent receiver and will be public.${why}`,
    };
  }
  return blocked ?? { verdict: "wallet_cannot_pay", ...expiry, rule: "ZIP 316", message: "This address has no receiver this software can pay. Ask the recipient for another address." };
}

/** The verdict for each funding pool, for UIs that ask before the user chooses which funds to spend. */
export function whoCanPay(address: string, ctx: Omit<SendContext, "funds">): Record<Funds, Verdict> {
  return {
    transparent: checkRecipient(address, { ...ctx, funds: "transparent" }),
    sapling: checkRecipient(address, { ...ctx, funds: "sapling" }),
    ironwood: checkRecipient(address, { ...ctx, funds: "ironwood" }),
  };
}
