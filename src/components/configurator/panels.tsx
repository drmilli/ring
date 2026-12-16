"use client";

import {
  COATINGS, COATING_FAMILIES, ENGRAVING_FONTS, ENGRAVING_ZONES, ENGRAVING_LIMITS, FINISHES, INLAYS, MODELS, MODEL_IDS,
  SIZES, STONES, coatingById, innerDiameterMm, type EngravingZone,
} from "@/data/catalog";
import { isEngraved, type ImageZone } from "@/lib/configurator/configuration";
import { type PriceTable } from "@/lib/configurator/pricing";
import { useConfigurator } from "@/lib/configurator/store";
import { Card, Chip, Swatch, cx } from "@/components/ui";
import { ModelCard } from "./controls";
import { FaceImageUpload } from "./FaceImageUpload";

const ZONE_LABELS: Record<EngravingZone, string> = { face: "Kopf", band: "Unten", left: "Links", right: "Rechts" };
export function ModelPanel() {
  const modelId = useConfigurator(s => s.config.modelId);
  const setModel = useConfigurator(s => s.setModel);
  const modelSelected = useConfigurator(s => s.modelSelected);
  return (
    <Card title="Siegelring wählen">
      <div className="grid grid-cols-2 gap-2.5">
        {MODEL_IDS.map(id => (
          <ModelCard key={id} id={id} active={modelSelected && id === modelId} onClick={() => setModel(id)} />
        ))}
      </div>
    </Card>
  );
}

export function MetalPanel({ prices }: { prices: PriceTable }) {
  const config = useConfigurator(s => s.config);
  const setCoating = useConfigurator(s => s.setCoating);
  const setFinish = useConfigurator(s => s.setFinish);
  const coating = coatingById(config.coatingId);
  const familyCoatings = COATINGS.filter(c => c.family === coating.family);
  const base = prices.models[config.modelId];

  const pickFamily = (familyId: string) => {
    if (familyId === coating.family) return;
    // Keep the karat when switching between families that offer it.
    const options = COATINGS.filter(c => c.family === familyId && base?.[c.id]?.[config.size] !== undefined);
    if (!options.length) return;
    setCoating((options.find(c => c.karat === coating.karat) ?? options[0]).id);
  };

  return (
    <>
      <Card title="Farbe">
        <div className="grid grid-cols-4 gap-2">
          {COATING_FAMILIES.map(f => (
            <Swatch key={f.id} color={f.swatch} label={f.name} active={f.id === coating.family}
              onClick={() => pickFamily(f.id)}
              disabled={!COATINGS.some(c => c.family === f.id && base?.[c.id]?.[config.size] !== undefined)} />
          ))}
        </div>
      </Card>

      {familyCoatings.length > 1 && (
        <Card title={`Feingehalt ${COATING_FAMILIES.find(f => f.id === coating.family)!.name}`}>
          <div className="flex flex-wrap gap-2">
            {familyCoatings.map(c => (
              <Chip key={c.id} active={c.id === coating.id} onClick={() => setCoating(c.id)}
                disabled={base?.[c.id]?.[config.size] === undefined}>
                {c.karat} Karat
              </Chip>
            ))}
          </div>
        </Card>
      )}

      <Card title="Oberfläche">
        <div className="grid grid-cols-2 gap-2">
          {FINISHES.map(f => (
            <Chip key={f.id} active={config.finish === f.id} onClick={() => setFinish(f.id)}>{f.label}</Chip>
          ))}
        </div>
      </Card>
    </>
  );
}

export function InlayPanel() {
  const inlayId = useConfigurator(s => s.config.inlayId);
  const setInlay = useConfigurator(s => s.setInlay);
  return (
    <Card title="Einlage">
      <div className="grid grid-cols-4 gap-2">
        {INLAYS.map(i => (
          <Swatch key={i.id} color={i.color} label={i.label} active={i.id === inlayId} onClick={() => setInlay(i.id)} />
        ))}
      </div>
    </Card>
  );
}

export function StonePanel() {
  const stoneId = useConfigurator(s => s.config.stoneId);
  const setStone = useConfigurator(s => s.setStone);
  return (
    <Card title="Steinbesatz">
      <div className="grid grid-cols-4 gap-2">
        {STONES.map(s => (
          <Swatch key={s.id} color={s.color} label={s.label} active={s.id === stoneId} onClick={() => setStone(s.id)} />
        ))}
      </div>
    </Card>
  );
}

export function EngravingPanel() {
  const config = useConfigurator(s => s.config);
  const zone = useConfigurator(s => s.engravingZone);
  const setZone = useConfigurator(s => s.setEngravingZone);
  const setEngraving = useConfigurator(s => s.setEngraving);
  const zones = MODELS[config.modelId].engravingZones;
  const line = config.engraving[zone];
  const limit = ENGRAVING_LIMITS[zone];
  // The face and the sides take an uploaded image; the band under the ring takes text.
  const mode = zone === "band" ? "text" : "image";

  return (
    <Card title="Gravur">
      <div className="mb-5 grid grid-cols-4 rounded-full bg-neutral-100 p-1">
        {ENGRAVING_ZONES.map(z => (
          <button key={z} type="button" disabled={!zones.includes(z)} onClick={() => setZone(z)}
            className={cx("rounded-full py-2.5 text-sm transition disabled:cursor-not-allowed disabled:opacity-35",
              z === zone ? "bg-ink text-white" : "text-neutral-600")}>
            {ZONE_LABELS[z]}
            {isEngraved(config.engraving[z]) && <span className="ml-1.5 inline-block size-1.5 rounded-full bg-ok align-middle" />}
          </button>
        ))}
      </div>

      {mode === "image" ? <FaceImageUpload key={zone} zone={zone as ImageZone} /> : (<>
      <label className="block">
        <span className="mb-1.5 flex justify-between text-xs uppercase tracking-wider text-muted">
          <span>Ihr Text</span><span>{line.text.length}/{limit}</span>
        </span>
        <input
          value={line.text}
          maxLength={limit}
          onChange={e => setEngraving(zone, { text: e.target.value.replace(/[^\p{L}\p{N} .,&+\-'♥]/gu, "") })}
          placeholder="Für immer 03.12.2026"
          className="w-full rounded-2xl border border-line bg-white px-4 py-3 text-lg outline-none focus:border-ink"
        />
      </label>

      <p className="mb-2 mt-5 text-xs uppercase tracking-wider text-muted">Schriftart</p>
      <div className="grid grid-cols-3 gap-2">
        {ENGRAVING_FONTS.map(f => (
          <button key={f.id} type="button" onClick={() => setEngraving(zone, { font: f.id })}
            aria-pressed={line.font === f.id}
            className={cx("rounded-2xl border px-3 py-3 text-center transition",
              line.font === f.id ? "border-ink bg-ink text-white" : "border-line hover:border-neutral-400")}>
            <span className="block text-2xl leading-none" style={{ fontFamily: `var(${f.cssVar})` }}>
              {line.text.trim().slice(0, 3) || "Aa"}
            </span>
            <span className="mt-1.5 block text-xs opacity-70">{f.label}</span>
          </button>
        ))}
      </div>
      </>)}
    </Card>
  );
}

/** Ring size slider styled like the width sliders in the design. */
export function SizePanel() {
  const size = useConfigurator(s => s.config.size);
  const setSize = useConfigurator(s => s.setSize);
  const i = SIZES.indexOf(size);
  const t = i / (SIZES.length - 1);
  return (
    <Card title={`Ringgröße ${size}`}>
      <div className="relative h-11 overflow-hidden rounded-full border border-line">
        <div className="rings-pattern absolute inset-0 opacity-60" />
        <div className="absolute inset-y-0 left-0 rounded-full bg-ink" style={{ width: `calc(${t} * (100% - 44px) + 44px)` }} />
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-white">{SIZES[0]}</span>
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-neutral-600">{SIZES.at(-1)}</span>
        <span className="pointer-events-none absolute top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-accent text-xs font-semibold text-black ring-2 ring-black/70"
          style={{ left: `calc(${t} * (100% - 44px) + 6px)` }}>
          {size}
        </span>
        <input type="range" min={0} max={SIZES.length - 1} step={1} value={i} aria-label="Ringgröße"
          onChange={e => setSize(SIZES[Number(e.target.value)])}
          className="absolute inset-0 cursor-pointer opacity-0" />
      </div>
      <details className="mt-3 text-sm text-muted">
        <summary className="cursor-pointer">Größenratgeber</summary>
        <p className="mt-2">Messen Sie den Innendurchmesser eines gut passenden Rings in Millimetern.
          Multiplizieren Sie ihn mit 3,14, um den Innenumfang zu erhalten. Wählen Sie die nächste angebotene Größe.
          Bei breiten Siegelringen empfiehlt sich eine Anprobe.</p>
      </details>
      {/* Ticks sit under the matching slider positions (the knob's centre). */}
      <div className="relative mt-2 h-4 text-xs text-muted">
        {[50, 60, 70, 80].map(s => (
          <span key={s} className="absolute -translate-x-1/2"
            style={{ left: `calc(${SIZES.indexOf(s) / (SIZES.length - 1)} * (100% - 44px) + 22px)` }}>{s}</span>
        ))}
      </div>
      <p className="mt-4 text-sm text-neutral-600">
        Innenumfang <strong className="font-medium text-ink">{size} mm</strong>
        {" · "}Innendurchmesser <strong className="font-medium text-ink">{innerDiameterMm(size).toFixed(1).replace(".", ",")} mm</strong>
      </p>
    </Card>
  );
}
