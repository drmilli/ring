import {
  ENGRAVING_FONTS, INLAYS, MODELS, STONES, coatingById, finishById,
} from "@/data/catalog";
import {
  describeImageAdjust, encodeConfiguration, type RingConfiguration,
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
    { key: "Oberfläche", value: finishById(c.finish).label },
    { key: "Größe", value: String(c.size) },
  ];
  if (c.inlayId) attrs.push({ key: "Einlage", value: INLAYS.find(i => i.id === c.inlayId)!.label });
  if (c.stoneId) attrs.push({ key: "Steine", value: STONES.find(s => s.id === c.stoneId)!.label });
  for (const [zone, name] of [["face", "Kopf"], ["left", "links"], ["right", "rechts"]] as const) {
    const image = c.engraving[zone].image;
    if (!image) continue;
    // Locally stored images (demo mode) have a site-relative URL; the workshop needs a full one.
    attrs.push({ key: `Gravurbild (${name})`, value: new URL(image.url, origin).toString() });
    if (image.invert) attrs.push({ key: `Gravurbild ${name} invertiert`, value: "Ja, helle Bereiche gravieren" });
    const placement = describeImageAdjust(image);
    // Side images are placed as seen from that side, with the head of the ring up.
    if (placement) attrs.push({ key: `Gravurbild ${name} Platzierung`, value: placement });
  }
  if (c.engraving.band.text.trim()) {
    attrs.push({ key: "Gravur (unten)", value: c.engraving.band.text.trim() });
    attrs.push({ key: "Schriftart (unten)", value: fontLabel(c.engraving.band.font) });
  }
  attrs.push({ key: "_configuration", value: encodeConfiguration(c) });
  return attrs;
}

export class CartError extends Error {}

/** Adds a configured ring (and its engraving service line) to the cart. */
export async function addConfiguredRing(c: RingConfiguration, origin: string, cartId?: string): Promise<CartSummary> {
  const { byModel, engraving } = await fetchRingProducts(true);
  const variant = findVariant(byModel[c.modelId], c.coatingId, c.size);
  if (!variant?.availableForSale) throw new CartError("Diese Kombination ist nicht verfügbar.");

  const lines = [{ merchandiseId: variant.id, quantity: 1, attributes: attributesFor(c, origin) }];
  const zones = engravedZones(c);
  const engravingVariant = engraving?.variants.nodes[0];
  if (zones.length && !engravingVariant?.availableForSale) {
    throw new CartError("Die Gravur ist derzeit nicht verfügbar. Bitte versuchen Sie es später erneut.");
  }
  if (zones.length && engravingVariant) {
    lines.push({
      merchandiseId: engravingVariant.id,
      quantity: zones.length,
      attributes: [{ key: "Für", value: `${MODELS[c.modelId].name}, ${zones.map(z => ({ face: "Kopf", band: "unten", left: "links", right: "rechts" })[z]).join(" + ")}` }],
    });
  }

  // Only replace a cart after confirming it has expired or been completed.
  if (cartId && !(await getCart(cartId))) cartId = undefined;
  if (cartId) {
    const data = await storefront<{
      cartLinesAdd: { cart: RawCart | null; userErrors: { message: string }[] };
    }>(
      `mutation Add($cartId: ID!, $lines: [CartLineInput!]!) {
        cartLinesAdd(cartId: $cartId, lines: $lines) { cart { ${CART_FIELDS} } userErrors { message } }
      }`,
      { cartId, lines },
    );
    if (data.cartLinesAdd.userErrors.length || !data.cartLinesAdd.cart)
      throw new CartError(data.cartLinesAdd.userErrors.map(e => e.message).join("; ") || "Warenkorb konnte nicht aktualisiert werden.");
    return summary(data.cartLinesAdd.cart);
  }

  const data = await storefront<{
    cartCreate: { cart: RawCart | null; userErrors: { message: string }[] };
  }>(
    `mutation Create($lines: [CartLineInput!]!) {
      cartCreate(input: { lines: $lines }) { cart { ${CART_FIELDS} } userErrors { message } }
    }`,
    { lines },
  );
  if (data.cartCreate.userErrors.length || !data.cartCreate.cart) throw new CartError(data.cartCreate.userErrors.map(e => e.message).join("; "));
  return summary(data.cartCreate.cart);
}

export async function getCart(cartId: string): Promise<CartSummary | null> {
  const data = await storefront<{ cart: RawCart | null }>(
    `query Cart($id: ID!) { cart(id: $id) { ${CART_FIELDS} } }`,
    { id: cartId },
  );
  return data.cart ? summary(data.cart) : null;
}
