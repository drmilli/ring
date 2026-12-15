import { z } from "zod";
import {
  COATINGS, DEFAULT_SIZE, ENGRAVING_FONTS, ENGRAVING_LIMITS, INLAYS, MODEL_IDS, MODELS, SIZES, STONES, sizeFromUs,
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

// An uploaded face image: stored by /api/engraving-image, either on this site
// (demo mode) or in Shopify Files. Only those two origins are accepted.
const ENGRAVING_IMAGE_URL = /^(\/api\/engraving-image\/[0-9a-f-]{36}\.png|https:\/\/cdn\.shopify\.com\/[\w\-./%]+(\?[\w=&.\-]*)?)$/;
const faceImage = z.object({
  url: z.string().max(500).regex(ENGRAVING_IMAGE_URL),
  // Engrave the light parts instead of the dark ones.
  invert: z.boolean(),
});

export const configurationSchema = z
  .object({
    modelId: z.enum(MODEL_IDS),
    coatingId: z.enum(COATINGS.map(c => c.id) as [string, ...string[]]),
    finish: z.object({ face: finish, shank: finish }),
    inlayId: z.enum(INLAYS.map(i => i.id) as [string, ...string[]]).nullable(),
    stoneId: z.enum(STONES.map(s => s.id) as [string, ...string[]]).nullable(),
    size: z.number().refine(s => SIZES.includes(s), "Unsupported ring size"),
    engraving: z.object({
      face: engravingLine("face").extend({ image: faceImage.nullable().default(null) }),
      band: engravingLine("band"),
      // Added later: designs saved before then have no side engravings.
      left: engravingLine("left").default({ text: "", font: "serif" }),
      right: engravingLine("right").default({ text: "", font: "serif" }),
    }),
  })
  .superRefine((c, ctx) => {
    // Options must match what the selected model supports (docs.md section 8.1).
    const m = MODELS[c.modelId];
    if (m.hasInlay !== (c.inlayId !== null)) ctx.addIssue({ code: "custom", message: "Inlay not supported" });
    if (m.hasStones !== (c.stoneId !== null)) ctx.addIssue({ code: "custom", message: "Stones not supported" });
    if (!m.engravingZones.includes("face") && (c.engraving.face.text || c.engraving.face.image))
      ctx.addIssue({ code: "custom", message: "Face engraving not supported" });
    if (c.engraving.face.text.trim())
      ctx.addIssue({ code: "custom", message: "The face takes an image only, not text" });
  });

export type RingConfiguration = z.infer<typeof configurationSchema>;

export function defaultsFor(modelId: ModelId, from?: RingConfiguration): RingConfiguration {
  const m = MODELS[modelId];
  return {
    modelId,
    coatingId: from?.coatingId ?? "palladium",
    finish: { ...m.defaultFinish },
    inlayId: m.hasInlay ? INLAYS[0].id : null,
    stoneId: m.hasStones ? STONES[0].id : null,
    size: from?.size ?? DEFAULT_SIZE,
    engraving: {
      face: m.engravingZones.includes("face")
        ? { ...(from?.engraving.face ?? { font: "serif", image: null }), text: "" }
        : { text: "", font: from?.engraving.face.font ?? "serif", image: null },
      band: from?.engraving.band ?? { text: "", font: "serif" },
      left: from?.engraving.left ?? { text: "", font: "serif" },
      right: from?.engraving.right ?? { text: "", font: "serif" },
    },
  };
}

/** True when a surface carries text or an image. */
export function isEngraved(line: { text: string; image?: unknown }) {
  return line.text.trim().length > 0 || Boolean(line.image);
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
    const data = JSON.parse(json);
    // Designs saved before the second engraving moved from inside the band to
    // its outside stored it as "inner".
    if (data?.engraving && "inner" in data.engraving && !("band" in data.engraving)) {
      const { inner, ...rest } = data.engraving;
      data.engraving = { ...rest, band: { ...inner, text: String(inner?.text ?? "").slice(0, ENGRAVING_LIMITS.band) } };
    }
    // The face used to take text as well as images; it now takes images only, so
    // older designs keep everything but their face text.
    if (data?.engraving?.face && typeof data.engraving.face === "object") data.engraving.face.text = "";
    // Designs saved before the switch to German sizes stored a US size (5 to 13).
    if (typeof data?.size === "number" && data.size < SIZES[0]) data.size = sizeFromUs(data.size);
    // Models can lose an option as the catalogue is corrected (UN-0089 turned out
    // to have no inlay): drop such options instead of rejecting the whole design.
    const model = MODELS[data?.modelId as ModelId];
    if (model) {
      if (!model.hasInlay) data.inlayId = null;
      if (!model.hasStones) data.stoneId = null;
    }
    const parsed = configurationSchema.safeParse(data);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
