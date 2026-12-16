import {
  COATINGS, ENGRAVING_HANDLE, MODELS, MODEL_IDS, SIZES, type ModelId,
} from "@/data/catalog";
import { site } from "@/config/site";
import { demoPriceTable, type PriceTable } from "@/lib/configurator/pricing";
import { shopifyConfigured, storefront } from "./client";

export interface Variant {
  id: string;
  availableForSale: boolean;
  price: { amount: string; currencyCode: string };
  selectedOptions: { name: string; value: string }[];
}

interface ProductNode {
  id: string;
  handle: string;
  variants: { nodes: Variant[] };
}

/** Fetches the eight ring products and the engraving product in one request. */
export async function fetchRingProducts(fresh = false) {
  const handles = [...MODEL_IDS.map(id => MODELS[id].shopifyHandle), ENGRAVING_HANDLE];
  const fields = handles.map((_, i) => `p${i}: product(handle: $h${i}) { ...P }`).join("\n");
  const query = `
    query RingProducts(${handles.map((_, i) => `$h${i}: String!`).join(", ")}) {
      ${fields}
    }
    fragment P on Product {
      id handle
      variants(first: 250) {
        nodes { id availableForSale price { amount currencyCode } selectedOptions { name value } }
      }
    }`;
  const vars = Object.fromEntries(handles.map((h, i) => [`h${i}`, h]));
  const data = await storefront<Record<string, ProductNode | null>>(query, vars, fresh ? {} : { revalidate: 300 });
  const byModel = Object.fromEntries(MODEL_IDS.map((id, i) => [id, data[`p${i}`]])) as Record<
    ModelId, ProductNode | null
  >;
  return { byModel, engraving: data[`p${handles.length - 1}`] };
}

const option = (v: Variant, name: string) =>
  v.selectedOptions.find(o => o.name.toLowerCase() === name.toLowerCase())?.value;

/** The variant for a coating and size. Products need "Coating" and "Size" options. */
export function findVariant(product: ProductNode | null, coatingId: string, size: number) {
  const coating = COATINGS.find(c => c.id === coatingId);
  return product?.variants.nodes.find(
    v => option(v, "Coating") === coating?.shopifyValue && Number(option(v, "Size")) === size,
  );
}

/** Prices for the configurator: from Shopify when connected, otherwise demo prices. */
export async function getPriceTable(): Promise<PriceTable> {
  if (!shopifyConfigured()) return demoPriceTable(site.currency);
  try {
    const { byModel, engraving } = await fetchRingProducts();
    let currency: string = site.currency;
    const models = Object.fromEntries(
      MODEL_IDS.map(id => {
        const prices: Record<string, Record<number, number>> = {};
        for (const c of COATINGS) {
          prices[c.id] = {};
          for (const size of SIZES) {
            const variant = findVariant(byModel[id], c.id, size);
            if (variant?.availableForSale) {
              const amount = Number(variant.price.amount);
              if (!Number.isFinite(amount) || amount < 0) throw new Error("Invalid Shopify price");
              prices[c.id][size] = amount;
              currency = variant.price.currencyCode;
            }
          }
        }
        return [id, prices];
      }),
    ) as PriceTable["models"];
    const service = engraving?.variants.nodes[0];
    const amount = Number(service?.price.amount);
    const engravingPrice = service?.availableForSale && Number.isFinite(amount) && amount >= 0 ? amount : null;
    return { source: "shopify", currency, models, engraving: engravingPrice };
  } catch (err) {
    console.error(err);
    return { source: "unavailable", currency: site.currency,
      models: Object.fromEntries(MODEL_IDS.map(id => [id, {}])) as PriceTable["models"], engraving: null };
  }
}
