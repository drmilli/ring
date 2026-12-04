import { z } from "zod";
import {
  COATINGS, ENGRAVING_FONTS, ENGRAVING_LIMITS, INLAYS, MODEL_IDS, MODELS, SIZES, STONES,
  type EngravingZone, type ModelId,
} from "@/data/catalog";

const finish = z.enum(["polished", "satin", "matte", "brushed"]);
const engravingLine = (zone: EngravingZone) =>
  z.object({
    // Letters, digits, spaces and a few symbols only: the text is engraved, never
    // rendered as HTML, but a strict allow-list keeps orders clean.
    text: z.string().max(ENGRAVING_LIMITS[zone]).regex(/^[\p{L}\p{N} .,&+\-'♥]*$/u),
    font: z.enum(ENGRAVING_FONTS.map(f => f.id) as [string, ...string[]]),
  });

export const configurationSchema = z
  .object({
    modelId: z.enum(MODEL_IDS),
    coatingId: z.enum(COATINGS.map(c => c.id) as [string, ...string[]]),
    finish: z.object({ face: finish, shank: finish }),
    inlayId: z.enum(INLAYS.map(i => i.id) as [string, ...string[]]).nullable(),
    stoneId: z.enum(STONES.map(s => s.id) as [string, ...string[]]).nullable(),
    size: z.number().refine(s => SIZES.includes(s), "Unsupported ring size"),
    engraving: z.object({ face: engravingLine("face"), inner: engravingLine("inner") }),
  })
  .superRefine((c, ctx) => {
    // Options must match what the selected model supports (docs.md section 8.1).
    const m = MODELS[c.modelId];
    if (m.hasInlay !== (c.inlayId !== null)) ctx.addIssue({ code: "custom", message: "Inlay not supported" });
    if (m.hasStones !== (c.stoneId !== null)) ctx.addIssue({ code: "custom", message: "Stones not supported" });
    if (!m.engravingZones.includes("face") && c.engraving.face.text)
      ctx.addIssue({ code: "custom", message: "Face engraving not supported" });
  });

export type RingConfiguration = z.infer<typeof configurationSchema>;

export function defaultsFor(modelId: ModelId, from?: RingConfiguration): RingConfiguration {
  const m = MODELS[modelId];
  return {
    modelId,
    coatingId: from?.coatingId ?? "gold-18k",
    finish: { ...m.defaultFinish },
    inlayId: m.hasInlay ? INLAYS[0].id : null,
    stoneId: m.hasStones ? STONES[0].id : null,
    size: from?.size ?? 8,
    engraving: {
      face: m.engravingZones.includes("face")
        ? from?.engraving.face ?? { text: "", font: "serif" }
        : { text: "", font: from?.engraving.face.font ?? "serif" },
      inner: from?.engraving.inner ?? { text: "", font: "serif" },
    },
  };
}

export const DEFAULT_CONFIGURATION = defaultsFor("UN-0088");

/** Compact, URL-safe encoding used for share links and saved designs. */
export function encodeConfiguration(c: RingConfiguration): string {
  const bytes = new TextEncoder().encode(JSON.stringify(c));
  let bin = "";
  bytes.forEach(b => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeConfiguration(code: string): RingConfiguration | null {
  try {
    const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
    const json = new TextDecoder().decode(Uint8Array.from(bin, ch => ch.charCodeAt(0)));
    const parsed = configurationSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
