import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { configurationSchema } from "@/lib/configurator/configuration";
import { shopifyConfigured } from "@/lib/shopify/client";
import { addConfiguredRing, CartError, getCart } from "@/lib/shopify/cart";

const CART_COOKIE = "cartId";

export async function GET() {
  if (!shopifyConfigured()) return NextResponse.json({ demo: true, cart: null });
  const cartId = (await cookies()).get(CART_COOKIE)?.value;
  const cart = cartId ? await getCart(cartId).catch(() => null) : null;
  return NextResponse.json({ demo: false, cart });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = configurationSchema.safeParse(body?.configuration);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Konfiguration" }, { status: 400 });
  }
  if (!shopifyConfigured()) return NextResponse.json({ demo: true, cart: null });

  const jar = await cookies();
  try {
    const cart = await addConfiguredRing(parsed.data, new URL(req.url).origin, jar.get(CART_COOKIE)?.value);
    jar.set(CART_COOKIE, cart.id, {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
      path: "/", maxAge: 60 * 60 * 24 * 14,
    });
    return NextResponse.json({ demo: false, cart });
  } catch (err) {
    const message = err instanceof CartError ? err.message : "Konnte nicht in den Warenkorb gelegt werden. Bitte versuchen Sie es erneut.";
    if (!(err instanceof CartError)) console.error(err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
