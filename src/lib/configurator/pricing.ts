import {
  COATINGS, DEMO_ENGRAVING_PRICE, ENGRAVING_ZONES, MODELS, MODEL_IDS, type ModelId,
} from "@/data/catalog";
import { isEngraved, type RingConfiguration } from "./configuration";

/** Prices for every model and coating, from Shopify or the demo catalogue. */
export interface PriceTable {
  source: "shopify" | "demo";
  currency: string;
  /** models[modelId][coatingId] = price, or missing when that variant is not sold. */
  models: Record<ModelId, Record<string, number>>;
  engraving: number;
}

export function demoPriceTable(currency: string): PriceTable {
  const models = Object.fromEntries(
    MODEL_IDS.map(id => [
      id,
      Object.fromEntries(COATINGS.map(c => [c.id, MODELS[id].demoPrice + c.demoSurcharge])),
    ]),
  ) as PriceTable["models"];
  return { source: "demo", currency, models, engraving: DEMO_ENGRAVING_PRICE };
}

export function engravedZones(c: RingConfiguration) {
  return ENGRAVING_ZONES.filter(z => isEngraved(c.engraving[z]));
}

export function priceOf(c: RingConfiguration, table: PriceTable) {
  const ring = table.models[c.modelId]?.[c.coatingId];
  const engraving = engravedZones(c).length * table.engraving;
  return { ring, engraving, total: ring === undefined ? undefined : ring + engraving };
}

export function formatPrice(amount: number | undefined, currency: string, locale = "de-DE") {
  if (amount === undefined) return "—";
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);
}
