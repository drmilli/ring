// Product catalogue for the configurator: ring models, coatings, finishes and
// options. Demo prices are placeholders; with Shopify connected, prices come from
// the store (see src/lib/shopify/pricing.ts).

// All eight rings are matched to the shop photos or turntable videos. To take one
// off the site, comment it out here, in MODELS below and in ShapeIcon in
// components/configurator/controls.tsx.
export const MODEL_IDS = [
  "UN-0085", "UN-0086", "UN-0087", "UN-0088",
  "UN-0089", "UN-0090", "UN-0091", "UN-0092",
] as const;
export type ModelId = (typeof MODEL_IDS)[number];

export type FinishId = "polished" | "satin" | "matte" | "brushed";
/** face: the head; band: under the ring; left/right: the outside of the shank. */
export type EngravingZone = "face" | "band" | "left" | "right";
export const ENGRAVING_ZONES: EngravingZone[] = ["face", "band", "left", "right"];

export interface RingModel {
  id: ModelId;
  /** Full name, e.g. "Siegelring Oval". */
  name: string;
  /** Short name for the tabs, e.g. "Oval". */
  label: string;
  shape: string;
  hasInlay: boolean;
  hasStones: boolean;
  engravingZones: EngravingZone[];
  defaultFinish: { face: FinishId; shank: FinishId };
  /** Shopify product handle. The product needs "Coating" and "Size" options. */
  shopifyHandle: string;
  demoPrice: number;
}

const model = (
  id: ModelId, title: string, shape: string, demoPrice: number,
  opts: Partial<Pick<RingModel, "hasInlay" | "hasStones" | "engravingZones" | "defaultFinish">> = {},
): RingModel => ({
  id,
  name: title ? `Siegelring ${title}` : "Siegelring",
  label: title || "Siegelring",
  shape,
  hasInlay: false,
  hasStones: false,
  engravingZones: ["face", "band", "left", "right"],
  defaultFinish: { face: "polished", shank: "polished" },
  shopifyHandle: `signet-${id.toLowerCase()}`,
  demoPrice,
  ...opts,
});

// Features per docs.md section 1.3. Prices are the shop prices (EUR) the client
// gave; UN-0087 is still a placeholder.
export const MODELS: Record<ModelId, RingModel> = {
  "UN-0085": model("UN-0085", "Octagon", "Achteckiger Kopf", 119),
  "UN-0086": model("UN-0086", "0.01 Karat", "Quadratischer Kopf, Eckstein", 139, { hasStones: true }),
  "UN-0087": model("UN-0087", "Silber Raute", "Rautenkopf, facettiert", 249),
  "UN-0088": model("UN-0088", "Rund", "Ovaler Kopf", 119),
  "UN-0089": model("UN-0089", "Oval", "Langer ovaler Kopf", 119),
  "UN-0090": model("UN-0090", "Silber Eckig Groß", "Langer Kopf, breite Schiene", 119),
  "UN-0091": model("UN-0091", "CZ", "Kissenkopf, Steinreihen", 109, { hasStones: true }),
  "UN-0092": model("UN-0092", "", "Kissenkopf", 99),
};

// Coatings from the BRAUNING coating sheet ("Unsere Beschichtungsmöglichkeiten").
// Colours are sampled from the sheet's swatches. Three rows on the sheet are
// crossed out and not offered.
export interface CoatingFamily {
  id: string;
  name: string;
  swatch: string;
}

export interface Coating {
  id: string;
  family: string;
  label: string;
  karat?: number;
  /** Swatch colour for the UI, sampled from the coating sheet (sRGB). */
  color: string;
  /** Reflectance colour for the 3D material (sRGB). Photos of metal look darker
   * and more saturated than the metal's own colour, so this is set separately. */
  pbr: string;
  /** Value of the Shopify "Coating" option for this coating. */
  shopifyValue: string;
  demoSurcharge: number;
}

export const COATING_FAMILIES: CoatingFamily[] = [
  { id: "yellow-gold", name: "Gelbgold", swatch: "#EEBC4E" },
  { id: "rose-gold", name: "Roségold", swatch: "#D78F6F" },
  { id: "palladium", name: "Palladium", swatch: "#BFB9B6" },
  { id: "ruthenium", name: "Schwarz Ruthenium", swatch: "#545253" },
];

export const COATINGS: Coating[] = [
  { id: "gold-24k", family: "yellow-gold", karat: 24, label: "24 Karat Vergoldung",
    color: "#F6CD64", pbr: "#FCC75E", shopifyValue: "24K Gold", demoSurcharge: 60 },
  { id: "gold-18k", family: "yellow-gold", karat: 18, label: "18 Karat Vergoldung",
    color: "#EEBC4E", pbr: "#F4CF86", shopifyValue: "18K Gold", demoSurcharge: 45 },
  { id: "gold-14k", family: "yellow-gold", karat: 14, label: "14 Karat Vergoldung",
    color: "#F0CE8C", pbr: "#F1D7A2", shopifyValue: "14K Gold", demoSurcharge: 35 },
  { id: "gold-9k", family: "yellow-gold", karat: 9, label: "9 Karat Vergoldung",
    color: "#DEB170", pbr: "#EAD3AE", shopifyValue: "9K Gold", demoSurcharge: 25 },
  { id: "rose-18k", family: "rose-gold", karat: 18, label: "18 Karat Roségold",
    color: "#D78F6F", pbr: "#F0BCA2", shopifyValue: "18K Rose Gold", demoSurcharge: 45 },
  { id: "palladium", family: "palladium", label: "Palladium",
    color: "#BFB9B6", pbr: "#DCD8D3", shopifyValue: "Palladium", demoSurcharge: 55 },
  { id: "ruthenium", family: "ruthenium", label: "Schwarz Ruthenium",
    color: "#545253", pbr: "#5C5A58", shopifyValue: "Black Ruthenium", demoSurcharge: 40 },
];

export const coatingById = (id: string) => COATINGS.find(c => c.id === id) ?? COATINGS[1];

export const FINISHES: { id: FinishId; label: string; roughness: number }[] = [
  // Polished is not a perfect mirror: a little roughness softens the reflections
  // the way real polished gold and silver look in product photos.
  { id: "polished", label: "Poliert", roughness: 0.15 },
  { id: "satin", label: "Seidenmatt", roughness: 0.28 },
  { id: "matte", label: "Matt", roughness: 0.45 },
  { id: "brushed", label: "Gebürstet", roughness: 0.3 },
];

export const finishById = (id: FinishId) => FINISHES.find(f => f.id === id)!;

// Inlay and stone options are still to be confirmed (docs.md section 16).
export const INLAYS = [{ id: "onyx", label: "Schwarzer Onyx", color: "#0B0B0D" }];
export const STONES = [{ id: "white", label: "Weiß", color: "#FFFFFF" }];

export const ENGRAVING_FONTS = [
  { id: "serif", label: "Serifen", cssVar: "--font-engrave-serif" },
  { id: "sans", label: "Serifenlos", cssVar: "--font-engrave-sans" },
  { id: "script", label: "Schreibschrift", cssVar: "--font-engrave-script" },
] as const;
export type EngravingFontId = (typeof ENGRAVING_FONTS)[number]["id"];

export const ENGRAVING_LIMITS: Record<EngravingZone, number> = { face: 6, band: 20, left: 12, right: 12 };
export const DEMO_ENGRAVING_PRICE = 25;
/** Shopify product handle for the engraving service, added as its own cart line. */
export const ENGRAVING_HANDLE = "engraving";

// German ring sizes, as in the shop: 48 to 90 in steps of 2. The size is the
// inner circumference in mm. Shopify "Size" option values use the same numbers.
export const SIZES = Array.from({ length: 22 }, (_, i) => 48 + i * 2);
export const DEFAULT_SIZE = 58;
export const innerDiameterMm = (size: number) => size / Math.PI;
/** Nearest offered size for a US size (designs saved before the switch). */
export const sizeFromUs = (us: number) => {
  const circumference = Math.PI * (11.63 + 0.8128 * us);
  return SIZES.reduce((best, s) => (Math.abs(s - circumference) < Math.abs(best - circumference) ? s : best));
};
