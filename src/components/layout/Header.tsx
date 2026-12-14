"use client";

import { ArrowUpRight, CalendarDays, Heart, Phone, Search, ShoppingBag, User } from "lucide-react";
import { useEffect } from "react";
import { site } from "@/config/site";
import { useCart } from "@/lib/cart-store";
import { formatPrice } from "@/lib/configurator/pricing";
import { IconButton, cx } from "@/components/ui";

export function Header() {
  const { count, subtotal, currency, checkoutUrl, refresh } = useCart();
  useEffect(() => { refresh(); }, [refresh]);

  return (
    <header className="flex items-center justify-between gap-3 px-3 pt-3 sm:px-4 sm:pt-4">
      <div className="flex gap-2">
        <IconButton aria-label="Anrufen"><Phone className="size-5" strokeWidth={1.6} /></IconButton>
        <IconButton aria-label="Termin buchen" className="max-sm:hidden"><CalendarDays className="size-5" strokeWidth={1.6} /></IconButton>
      </div>
      <a href="/" className="block shrink-0" aria-label={`${site.brand} ${site.tagline}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- small static logo */}
        <img src={site.logo} alt={`${site.brand} ${site.tagline}`} width={827} height={460}
          className="h-14 w-auto sm:h-[72px]" />
      </a>
      <div className="flex gap-2">
        <IconButton aria-label="Suche" className="max-sm:hidden"><Search className="size-5" strokeWidth={1.6} /></IconButton>
        <a
          href={checkoutUrl ?? "#"}
          aria-label={`Warenkorb, ${count} Artikel`}
          className="flex items-center gap-3 rounded-full bg-white py-1 pl-1 pr-5 shadow-sm"
        >
          <span className="relative grid size-12 place-items-center rounded-full bg-ink text-white">
            <ShoppingBag className="size-5" strokeWidth={1.8} />
            {count > 0 && (
              <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-accent text-[11px] font-semibold text-ink ring-2 ring-white">
                {count}
              </span>
            )}
          </span>
          <span className="text-[15px] max-sm:hidden">{formatPrice(subtotal, currency ?? site.currency, site.locale)}</span>
        </a>
        <IconButton aria-label="Merkliste" className="max-md:hidden"><Heart className="size-5" strokeWidth={1.6} /></IconButton>
        <IconButton aria-label="Konto" className="max-md:hidden"><User className="size-5" strokeWidth={1.6} /></IconButton>
      </div>
    </header>
  );
}

export function NavPills() {
  return (
    <nav className="scrollbar-none flex gap-2 overflow-x-auto px-3 pt-5 max-sm:pt-3 sm:px-4">
      {site.nav.map(item => (
        <a key={item.label} href={item.href}
          className={cx(
            "inline-flex shrink-0 items-center gap-2 rounded-full border px-6 py-3.5 text-[15px] transition max-sm:px-4 max-sm:py-2 max-sm:text-sm",
            "active" in item && item.active ? "border-ink bg-ink text-white" : "border-line text-neutral-600 hover:text-ink",
          )}>
          {item.label}
          {"active" in item && item.active && <ArrowUpRight className="size-4 rotate-90" />}
        </a>
      ))}
      <span className="flex-1" />
      {site.navRight.map(item => (
        <a key={item.label} href={item.href}
          className="inline-flex shrink-0 items-center gap-3 rounded-full border border-line px-6 py-3.5 text-[15px] text-neutral-600 hover:text-ink max-lg:hidden">
          {item.label} <ArrowUpRight className="size-4" />
        </a>
      ))}
    </nav>
  );
}
