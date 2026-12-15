import {
  ENGRAVING_FONTS, INLAYS, MODELS, STONES, coatingById, finishById,
} from "@/data/catalog";
import {
  encodeConfiguration, type RingConfiguration,
} from "@/lib/configurator/configuration";
import { engravedZones } from "@/lib/configurator/pricing";
import { storefront } from "./client";
import { fetchRingProducts, findVariant } from "./products";

export interface CartSummary {
  id: string;
  checkoutUrl: string;
  totalQuantity: number;
  subtotal: { amount: string; currencyCode: string };
}

const CART_FIELDS = `id checkoutUrl totalQuantity cost { subtotalAmount { amount currencyCode } }`;

type RawCart = {
  id: string; checkoutUrl: string; totalQuantity: number;
  cost: { subtotalAmount: { amount: string; currencyCode: string } };
};
const summary = (c: RawCart): CartSummary => ({
  id: c.id, checkoutUrl: c.checkoutUrl, totalQuantity: c.totalQuantity, subtotal: c.cost.subtotalAmount,
});

const fontLabel = (id: string) => ENGRAVING_FONTS.find(f => f.id === id)?.label ?? id;

/**
 * Line-item properties stored with the order, so the workshop sees the full
 * configuration. "_configuration" (hidden from customers by most themes) holds
 * the encoded design for re-opening it in the configurator.
 */
function attributesFor(c: RingConfiguration, origin: string) {
  const attrs: { key: string; value: string }[] = [
    { key: "Modell", value: MODELS[c.modelId].name },
    { key: "Beschichtung", value: coatingById(c.coatingId).label },
    { key: "Oberfläche Kopf", value: finishById(c.finish.face).label },
    { key: "Oberfläche Ringschiene", value: finishById(c.finish.shank).label },
    { key: "Größe", value: String(c.size) },
  ];
  if (c.inlayId) attrs.push({ key: "Einlage", value: INLAYS.find(i => i.id === c.inlayId)!.label });
  if (c.stoneId) attrs.push({ key: "Steine", value: STONES.find(s => s.id === c.stoneId)!.label });
  if (c.engraving.face.image) {
    // Locally stored images (demo mode) have a site-relative URL; the workshop needs a full one.
    const url = new URL(c.engraving.face.image.url, origin).toString();
    attrs.push({ key: "Gravurbild (Kopf)", value: url });
    if (c.engraving.face.image.invert) attrs.push({ key: "Gravurbild invertiert", value: "Ja, helle Bereiche gravieren" });
  }
  if (c.engraving.face.text.trim()) {
    attrs.push({ key: "Gravur (Kopf)", value: c.engraving.face.text.trim() });
    attrs.push({ key: "Schriftart (Kopf)", value: fontLabel(c.engraving.face.font) });
  }
  if (c.engraving.band.text.trim()) {
    attrs.push({ key: "Gravur (unten)", value: c.engraving.band.text.trim() });
    attrs.push({ key: "Schriftart (unten)", value: fontLabel(c.engraving.band.font) });
  }
  for (const [zone, name] of [["left", "links"], ["right", "rechts"]] as const) {
    if (!c.engraving[zone].text.trim()) continue;
    attrs.push({ key: `Gravur (${name})`, value: c.engraving[zone].text.trim() });
    attrs.push({ key: `Schriftart (${name})`, value: fontLabel(c.engraving[zone].font) });
  }
  attrs.push({ key: "_configuration", value: encodeConfiguration(c) });
  return attrs;
}

export class CartError extends Error {}

/** Adds a configured ring (and its engraving service line) to the cart. */
export async function addConfiguredRing(c: RingConfiguration, origin: string, cartId?: string): Promise<CartSummary> {
  const { byModel, engraving } = await fetchRingProducts();
  const variant = findVariant(byModel[c.modelId], c.coatingId, c.size);
  if (!variant?.availableForSale) throw new CartError("Diese Kombination ist nicht verfügbar.");

  const lines = [{ merchandiseId: variant.id, quantity: 1, attributes: attributesFor(c, origin) }];
  const zones = engravedZones(c);
  const engravingVariant = engraving?.variants.nodes[0];
  if (zones.length && engravingVariant) {
    lines.push({
      merchandiseId: engravingVariant.id,
      quantity: zones.length,
      attributes: [{ key: "Für", value: `${MODELS[c.modelId].name}, ${zones.map(z => ({ face: "Kopf", band: "unten", left: "links", right: "rechts" })[z]).join(" + ")}` }],
    });
  }

  if (cartId) {
    const data = await storefront<{
      cartLinesAdd: { cart: RawCart | null; userErrors: { message: string }[] };
    }>(
      `mutation Add($cartId: ID!, $lines: [CartLineInput!]!) {
        cartLinesAdd(cartId: $cartId, lines: $lines) { cart { ${CART_FIELDS} } userErrors { message } }
      }`,
      { cartId, lines },
    );
    if (data.cartLinesAdd.cart) return summary(data.cartLinesAdd.cart);
    // An expired or completed cart falls through to a new one.
  }

  const data = await storefront<{
    cartCreate: { cart: RawCart | null; userErrors: { message: string }[] };
  }>(
    `mutation Create($lines: [CartLineInput!]!) {
      cartCreate(input: { lines: $lines }) { cart { ${CART_FIELDS} } userErrors { message } }
    }`,
    { lines },
  );
  if (!data.cartCreate.cart) throw new CartError(data.cartCreate.userErrors.map(e => e.message).join("; "));
  return summary(data.cartCreate.cart);
}

export async function getCart(cartId: string): Promise<CartSummary | null> {
  const data = await storefront<{ cart: RawCart | null }>(
    `query Cart($id: ID!) { cart(id: $id) { ${CART_FIELDS} } }`,
    { id: cartId },
  );
  return data.cart ? summary(data.cart) : null;
}
