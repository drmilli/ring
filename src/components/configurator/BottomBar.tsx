"use client";

import { ArrowRight, Download, FileText, Link2, RotateCcw, ShoppingBag, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { site } from "@/config/site";
import {
  ENGRAVING_FONTS, INLAYS, MODELS, STONES, coatingById, finishById, innerDiameterMm,
} from "@/data/catalog";
import { useCart } from "@/lib/cart-store";
import {
  decodeConfiguration, describeImageAdjust, encodeConfiguration, type RingConfiguration,
} from "@/lib/configurator/configuration";
import { engravedZones, formatPrice, priceOf, type PriceTable } from "@/lib/configurator/pricing";
import { STEPS, useConfigurator } from "@/lib/configurator/store";
import { CheckBadge, cx } from "@/components/ui";
import { ShapeIcon } from "./controls";

const STORAGE_KEY = "ring-designs";
type Saved = { id: string; savedAt: string; code: string };

function useSavedDesigns() {
  const [items, setItems] = useState<Saved[]>([]);
  useEffect(() => {
    try { setItems(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]")); } catch { setItems([]); }
  }, []);
  const persist = (next: Saved[]) => { setItems(next); localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); };
  return { items, persist };
}

const shareUrl = (c: RingConfiguration) => `${location.origin}${location.pathname}?c=${encodeConfiguration(c)}`;

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/25 p-4 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal aria-label={title} onClick={e => e.stopPropagation()}
        className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-[28px] bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Schließen" className="grid size-9 place-items-center rounded-full hover:bg-neutral-100">
            <X className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function summaryRows(c: RingConfiguration) {
  const font = (id: string) => ENGRAVING_FONTS.find(f => f.id === id)?.label;
  const rows: [string, string][] = [
    ["Modell", `${MODELS[c.modelId].name}, ${MODELS[c.modelId].shape}`],
    ["Beschichtung", coatingById(c.coatingId).label],
    ["Oberfläche", finishById(c.finish).label],
  ];
  if (c.inlayId) rows.push(["Einlage", INLAYS.find(i => i.id === c.inlayId)!.label]);
  if (c.stoneId) rows.push(["Steine", STONES.find(s => s.id === c.stoneId)!.label]);
  rows.push(["Größe", `${c.size} (${innerDiameterMm(c.size).toFixed(1).replace(".", ",")} mm Innendurchmesser)`]);
  for (const [zone, name] of [["face", "Kopf"], ["left", "links"], ["right", "rechts"]] as const) {
    const image = c.engraving[zone].image;
    if (!image) continue;
    const placement = describeImageAdjust(image);
    rows.push([`Gravur, ${name}`, `Ihr Bild${image.invert ? " (invertiert)" : ""}${placement ? `, ${placement}` : ""}`]);
  }
  if (c.engraving.band.text.trim()) rows.push(["Gravur, unten", `„${c.engraving.band.text}“ · ${font(c.engraving.band.font)}`]);
  return rows;
}

function SaveLoadDialog({ onClose }: { onClose: () => void }) {
  const config = useConfigurator(s => s.config);
  const load = useConfigurator(s => s.load);
  const notify = useCart(s => s.notify);
  const { items, persist } = useSavedDesigns();

  const save = () => {
    persist([{ id: crypto.randomUUID(), savedAt: new Date().toISOString(), code: encodeConfiguration(config) }, ...items].slice(0, 20));
    notify("Design auf diesem Gerät gespeichert.");
  };
  const copy = async () => {
    await navigator.clipboard.writeText(shareUrl(config));
    notify("Link zum Teilen kopiert.");
  };

  return (
    <Dialog title="Speichern / Laden" onClose={onClose}>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={save} className="rounded-full bg-ink px-4 py-3 text-sm text-white">Design speichern</button>
        <button type="button" onClick={copy} className="inline-flex items-center justify-center gap-2 rounded-full border border-line px-4 py-3 text-sm">
          <Link2 className="size-4" /> Link kopieren
        </button>
      </div>
      <h3 className="mb-2 mt-6 text-sm text-muted">Auf diesem Gerät gespeichert</h3>
      {items.length === 0 && <p className="text-sm text-neutral-500">Noch keine gespeicherten Designs.</p>}
      <ul className="divide-y divide-neutral-100">
        {items.map(item => {
          const c = decodeConfiguration(item.code);
          if (!c) return null;
          return (
            <li key={item.id} className="flex items-center gap-3 py-3">
              <ShapeIcon id={c.modelId} className="size-8 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{MODELS[c.modelId].name} · {coatingById(c.coatingId).label}</p>
                <p className="text-xs text-muted">{new Date(item.savedAt).toLocaleString(site.locale)}</p>
              </div>
              <button type="button" onClick={() => { load(c); onClose(); }} className="rounded-full border border-line px-3 py-1.5 text-sm">Laden</button>
              <button type="button" aria-label="Löschen" onClick={() => persist(items.filter(i => i.id !== item.id))}
                className="grid size-8 place-items-center rounded-full text-neutral-500 hover:bg-neutral-100"><Trash2 className="size-4" /></button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}

function DetailDialog({ prices, onClose }: { prices: PriceTable; onClose: () => void }) {
  const config = useConfigurator(s => s.config);
  const p = priceOf(config, prices);
  const fmt = (n?: number) => formatPrice(n, prices.currency, site.locale);
  return (
    <Dialog title="Ringdetails" onClose={onClose}>
      <dl className="divide-y divide-neutral-100 text-sm">
        {summaryRows(config).map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>
        ))}
      </dl>
      <dl className="mt-4 space-y-1.5 rounded-2xl bg-neutral-50 p-4 text-sm">
        <div className="flex justify-between"><dt>Ring</dt><dd>{fmt(p.ring)}</dd></div>
        {engravedZones(config).length > 0 && (
          <div className="flex justify-between"><dt>Gravur × {engravedZones(config).length}</dt><dd>{fmt(p.engraving)}</dd></div>
        )}
        <div className="flex justify-between border-t border-neutral-200 pt-2 text-base font-medium"><dt>Gesamt</dt><dd>{fmt(p.total)}</dd></div>
      </dl>
    </Dialog>
  );
}

export function BottomBar({ prices }: { prices: PriceTable }) {
  const config = useConfigurator(s => s.config);
  const modelSelected = useConfigurator(s => s.modelSelected);
  const reset = useConfigurator(s => s.reset);
  const step = useConfigurator(s => s.step);
  const setStep = useConfigurator(s => s.setStep);
  const { add, busy } = useCart();
  // The price only appears on the last step; before that the bar leads on to the next step.
  const steps = STEPS.filter(s => s.available(config.modelId));
  const next = steps[steps.findIndex(s => s.id === step) + 1];
  const [dialog, setDialog] = useState<"save" | "detail" | null>(null);
  const p = priceOf(config, prices);
  const coating = coatingById(config.coatingId);

  const outline = "inline-flex items-center justify-center gap-2 rounded-full border border-line px-5 py-3 text-[15px] text-neutral-700 transition hover:border-neutral-400 hover:text-ink max-sm:gap-1.5 max-sm:px-2 max-sm:py-2 max-sm:text-[13px]";

  // On phones and tablets the bar stays fixed at the bottom, clear of the
  // browser's home indicator. The configurator reserves space for it below.
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[28px] bg-white/85 p-4 sm:gap-4 sm:p-5 max-lg:fixed max-lg:inset-x-3 max-lg:bottom-[calc(env(safe-area-inset-bottom)+0.5rem)] max-lg:z-30 max-lg:bg-white/95 max-lg:shadow-[0_8px_30px_rgba(0,0,0,0.35)] max-lg:backdrop-blur max-sm:gap-2 max-sm:rounded-3xl max-sm:p-3">
      {modelSelected && <div className="flex items-center gap-2 max-lg:hidden">
        <span className="relative grid h-[68px] w-[60px] place-items-center rounded-2xl bg-ink text-white">
          <ShapeIcon id={config.modelId} className="size-6" />
          <span className="absolute bottom-1.5 text-[11px]">{config.modelId.slice(3)}</span>
          <CheckBadge className="absolute -right-1 -top-1" />
        </span>
        <span className="grid h-[68px] w-[52px] place-items-center rounded-2xl" style={{ background: coating.color }}
          title={coating.label} aria-label={coating.label} />
      </div>}

      <div className="flex flex-wrap gap-2 lg:ml-6 max-sm:order-last max-sm:grid max-sm:w-full max-sm:grid-flow-col max-sm:auto-cols-fr">
        <button type="button" onClick={reset} className={cx(outline, "border-dashed")}><RotateCcw className="size-4 shrink-0" /> Zurücksetzen</button>
        <button type="button" disabled={!modelSelected} onClick={() => setDialog("save")} className={outline}><Download className="size-4 shrink-0" /> Speichern</button>
        {!next && <button type="button" onClick={() => setDialog("detail")} className={outline}><FileText className="size-4 shrink-0" /> Details</button>}
      </div>

      {next ? (
        <div className="flex w-full justify-end sm:ml-auto sm:w-auto">
          <button type="button" disabled={step === "model" && !modelSelected} onClick={() => setStep(next.id)}
            className="inline-flex items-center gap-3 rounded-full bg-ink px-7 py-4 text-[15px] text-white transition hover:bg-neutral-800 max-sm:w-full max-sm:justify-center max-sm:py-3 disabled:opacity-40 disabled:cursor-not-allowed">
            {step === "model" && !modelSelected ? "Bitte einen Siegelring wählen" : `Weiter: ${next.label}`} <ArrowRight className="size-4" />
          </button>
        </div>
      ) : (
      <div className="flex w-full items-center justify-between gap-5 sm:ml-auto sm:w-auto">
        <button type="button" disabled={busy || p.total === undefined}
          onClick={() => add(config, p.total, prices.currency)}
          className="inline-flex items-center gap-3 rounded-full bg-ink px-7 py-4 text-[15px] text-white transition hover:bg-neutral-800 disabled:opacity-50 max-sm:order-last max-sm:px-5 max-sm:py-3">
          {busy ? "Wird hinzugefügt…" : "In den Warenkorb"} <ShoppingBag className="size-4" />
        </button>
        <div className="text-right max-sm:text-left">
          <p className="text-sm text-muted max-sm:text-xs">{prices.source === "demo" ? "Demopreis" : "Gesamtpreis"}</p>
          {p.total === undefined && <p role="status" className="max-w-60 text-xs text-amber-800">
            {prices.source === "unavailable" ? "Preise derzeit nicht verfügbar." : p.engraving === undefined
              ? "Gravur derzeit nicht verfügbar." : "Diese Beschichtung ist in Ihrer Größe nicht verfügbar."}
          </p>}
          <p className="text-3xl font-semibold tracking-tight max-sm:text-2xl">{formatPrice(p.total, prices.currency, site.locale)}</p>
        </div>
      </div>
      )}

      {dialog === "save" && <SaveLoadDialog onClose={() => setDialog(null)} />}
      {dialog === "detail" && <DetailDialog prices={prices} onClose={() => setDialog(null)} />}
    </div>
  );
}

export function Toast() {
  const toast = useCart(s => s.toast);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!toast) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 4500);
    return () => clearTimeout(t);
  }, [toast]);
  if (!toast) return null;
  return (
    <div role="status" aria-live="polite"
      className={cx("fixed bottom-6 max-lg:bottom-40 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 rounded-full bg-ink px-6 py-3.5 text-sm text-white shadow-xl transition",
        visible ? "opacity-100" : "pointer-events-none translate-y-3 opacity-0")}>
      {toast.message}
      {toast.href && <a href={toast.href} className="rounded-full bg-accent px-3 py-1 font-medium text-black">Zur Kasse</a>}
    </div>
  );
}
