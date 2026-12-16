"use client";

import { ArrowUpRight, ShoppingBag } from "lucide-react";
import { useEffect } from "react";
import { site } from "@/config/site";
import { useCart } from "@/lib/cart-store";
import { formatPrice } from "@/lib/configurator/pricing";
import { useConfigurator, type StepId } from "@/lib/configurator/store";
import { cx } from "@/components/ui";

export function Header() {
  const { count, subtotal, currency, checkoutUrl, refresh } = useCart();
  useEffect(() => { refresh(); }, [refresh]);

  return (
    <header className="flex items-center justify-between gap-3 px-3 pt-3 sm:px-4 sm:pt-4">
      <a href="/" className="block shrink-0" aria-label={`${site.brand} ${site.tagline}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- small static logo */}
        <img src={site.logo} alt={`${site.brand} ${site.tagline}`} width={827} height={460}
          className="h-14 w-auto sm:h-[72px]" />
      </a>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => checkoutUrl ? location.assign(checkoutUrl) : useCart.getState().notify(count ? "Ihr Demo-Warenkorb kann nicht bestellt werden." : "Ihr Warenkorb ist leer.")}
          aria-label={`Warenkorb, ${count} Artikel`}
          className="flex items-center gap-3 rounded-full bg-white py-1 pl-1 pr-5 shadow-sm"
        >
          <span className="relative grid size-12 place-items-center rounded-full bg-ink text-white">
            <ShoppingBag className="size-5" strokeWidth={1.8} />
            {count > 0 && (
              <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-accent text-[11px] font-semibold text-black ring-2 ring-white">
                {count}
              </span>
            )}
          </span>
          <span className="text-[15px] max-sm:hidden">{formatPrice(subtotal, currency ?? site.currency, site.locale)}</span>
        </button>
      </div>
    </header>
  );
}

export function NavPills() {
  const setStep = useConfigurator(s => s.setStep);
  const step = useConfigurator(s => s.step);
  const modelSelected = useConfigurator(s => s.modelSelected);
  const go = (next: StepId) => {
    setStep(next);
    document.getElementById("configurator")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <nav className="scrollbar-none flex gap-2 overflow-x-auto px-3 pt-5 max-sm:pt-3 sm:px-4">
      {site.nav.map(item => (
        <button type="button" key={item.label} onClick={() => go(item.step)} disabled={!modelSelected && item.step !== "size" && item.step !== "model"} aria-pressed={step === item.step}
          className={cx(
            "inline-flex shrink-0 items-center gap-2 rounded-full border px-6 py-3.5 text-[15px] transition max-sm:px-4 max-sm:py-2 max-sm:text-sm disabled:opacity-40 disabled:cursor-not-allowed",
            step === item.step ? "border-ink bg-ink text-white" : "border-line text-neutral-600 hover:text-ink",
          )}>
          {item.label}
          {step === item.step && <ArrowUpRight className="size-4 rotate-90" />}
        </button>
      ))}
    </nav>
  );
}
