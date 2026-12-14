"use client";

import { create } from "zustand";
import type { RingConfiguration } from "@/lib/configurator/configuration";

interface CartState {
  demo: boolean;
  count: number;
  subtotal: number;
  currency: string | null;
  checkoutUrl: string | null;
  busy: boolean;
  toast: { message: string; href?: string; id: number } | null;
  refresh: () => Promise<void>;
  add: (c: RingConfiguration, demoPrice: number | undefined, currency: string) => Promise<void>;
  notify: (message: string, href?: string) => void;
}

type CartResponse = {
  demo: boolean;
  error?: string;
  cart: null | { checkoutUrl: string; totalQuantity: number; subtotal: { amount: string; currencyCode: string } };
};

export const useCart = create<CartState>((set, get) => ({
  demo: true,
  count: 0,
  subtotal: 0,
  currency: null,
  checkoutUrl: null,
  busy: false,
  toast: null,

  refresh: async () => {
    const res = await fetch("/api/cart").then(r => r.json() as Promise<CartResponse>).catch(() => null);
    if (!res) return;
    set({ demo: res.demo });
    if (res.cart) {
      set({
        count: res.cart.totalQuantity, subtotal: Number(res.cart.subtotal.amount),
        currency: res.cart.subtotal.currencyCode, checkoutUrl: res.cart.checkoutUrl,
      });
    }
  },

  add: async (configuration, demoPrice, currency) => {
    set({ busy: true });
    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ configuration }),
      });
      const data = (await res.json()) as CartResponse;
      if (!res.ok) throw new Error(data.error ?? "Konnte nicht in den Warenkorb gelegt werden.");
      if (data.demo) {
        // Demo mode: keep a local cart so the flow can be tried without Shopify.
        set(s => ({ demo: true, count: s.count + 1, subtotal: s.subtotal + (demoPrice ?? 0), currency }));
        get().notify("In den Warenkorb gelegt (Demomodus: Shopify verbinden, um zu bestellen).");
      } else if (data.cart) {
        set({
          demo: false, count: data.cart.totalQuantity, subtotal: Number(data.cart.subtotal.amount),
          currency: data.cart.subtotal.currencyCode, checkoutUrl: data.cart.checkoutUrl,
        });
        get().notify("In den Warenkorb gelegt.", data.cart.checkoutUrl);
      }
    } catch (err) {
      get().notify(err instanceof Error ? err.message : "Konnte nicht in den Warenkorb gelegt werden.");
    } finally {
      set({ busy: false });
    }
  },

  notify: (message, href) => set(s => ({ toast: { message, href, id: (s.toast?.id ?? 0) + 1 } })),
}));
