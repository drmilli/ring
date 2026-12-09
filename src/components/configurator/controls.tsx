"use client";

import { ArrowLeftRight, ArrowRight, ArrowUpDown } from "lucide-react";
import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { MODELS, MODEL_IDS, type ModelId } from "@/data/catalog";
import { STEPS, useConfigurator } from "@/lib/configurator/store";
import { CheckBadge, cx } from "@/components/ui";

/** Dotted rotation scrubber with a hatched, draggable thumb (as in the design). */
export function Scrubber({ orientation, value, min, max, onChange, label }: {
  orientation: "horizontal" | "vertical"; value: number; min: number; max: number;
  onChange: (v: number) => void; label: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const horizontal = orientation === "horizontal";
  const t = (Math.min(max, Math.max(min, value)) - min) / (max - min);

  const fromPointer = (e: PointerEvent) => {
    const r = track.current!.getBoundingClientRect();
    const f = horizontal ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height;
    onChange(Math.round(min + Math.min(1, Math.max(0, f)) * (max - min)));
  };
  const onKey = (e: KeyboardEvent) => {
    const step = (max - min) / 36;
    if (["ArrowRight", "ArrowDown"].includes(e.key)) onChange(Math.min(max, value + step));
    if (["ArrowLeft", "ArrowUp"].includes(e.key)) onChange(Math.max(min, value - step));
  };

  return (
    <div
      ref={track}
      role="slider" tabIndex={0} aria-label={label} aria-orientation={orientation}
      aria-valuemin={min} aria-valuemax={max} aria-valuenow={Math.round(value)}
      onKeyDown={onKey}
      onPointerDown={e => { (e.target as Element).setPointerCapture(e.pointerId); fromPointer(e); }}
      onPointerMove={e => e.buttons && fromPointer(e)}
      className={cx(
        "relative touch-none select-none rounded-full bg-white/75 outline-none focus-visible:ring-2 focus-visible:ring-ink",
        horizontal ? "dots-x h-8 w-[300px]" : "dots-y h-[300px] w-8",
      )}
    >
      <div
        className={cx("hatch pointer-events-none absolute grid place-items-center rounded-full bg-white/60",
          horizontal ? "top-0 h-8 w-[124px]" : "left-0 h-[124px] w-8")}
        style={horizontal ? { left: `calc(${t} * (100% - 124px))` } : { top: `calc(${t} * (100% - 124px))` }}
      >
        <span className="grid size-6 place-items-center rounded-full bg-accent">
          {horizontal ? <ArrowLeftRight className="size-3.5" /> : <ArrowUpDown className="size-3.5" />}
        </span>
      </div>
    </div>
  );
}

/** Small outline of each model's face, used on tabs and model cards. */
export function ShapeIcon({ id, className }: { id: ModelId; className?: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.6 };
  const shape = {
    "UN-0085": <rect x="5" y="5" width="14" height="14" rx="2.5" {...common} />,
    // "UN-0086": <><rect x="5" y="5" width="14" height="14" rx="2.5" {...common} /><circle cx="8" cy="8" r="1.2" fill="currentColor" /></>,
    // "UN-0087": <><circle cx="12" cy="12" r="8" {...common} /><path d="M12 5.5 L15.5 12 L12 18.5 L8.5 12 Z" {...common} /></>,
    "UN-0088": <ellipse cx="12" cy="12" rx="7" ry="7.6" {...common} />,
    "UN-0089": <ellipse cx="12" cy="12" rx="6" ry="8" {...common} />,
    // "UN-0090": <><rect x="4.5" y="5" width="15" height="14" rx="3" {...common} /><rect x="6.3" y="6.8" width="2.6" height="10.4" fill="currentColor" /></>,
    // "UN-0091": <><rect x="5" y="6" width="14" height="12" rx="2" {...common} /><rect x="10.5" y="7.5" width="3" height="9" fill="currentColor" /><path d="M7 8v8M17 8v8" {...common} strokeDasharray="1 1.4" /></>,
    // "UN-0092": <><rect x="5" y="5" width="14" height="14" rx="4" {...common} /><path d="M16.5 8v8" {...common} strokeDasharray="1 1.4" /></>,
  }[id];
  return <svg viewBox="0 0 24 24" className={className} aria-hidden>{shape}</svg>;
}

export function ModelTabs() {
  const modelId = useConfigurator(s => s.config.modelId);
  const setModel = useConfigurator(s => s.setModel);
  return (
    <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
      {MODEL_IDS.map(id => {
        const active = id === modelId;
        return (
          <button key={id} type="button" onClick={() => setModel(id)} aria-pressed={active}
            className={cx(
              "inline-flex shrink-0 items-center gap-2 rounded-full px-5 py-3.5 text-[15px] transition max-sm:flex-1 max-sm:justify-center max-sm:px-3 max-sm:py-2.5 max-sm:text-sm",
              active ? "bg-ink text-white shadow-lg shadow-black/15" : "bg-white text-neutral-700 shadow-sm hover:shadow-md",
            )}>
            <ShapeIcon id={id} className="size-5" />
            {id}
          </button>
        );
      })}
    </div>
  );
}

export function StepMenu({ className }: { className?: string }) {
  const step = useConfigurator(s => s.step);
  const setStep = useConfigurator(s => s.setStep);
  const modelId = useConfigurator(s => s.config.modelId);
  return (
    <nav aria-label="Configuration steps" className={cx("flex gap-1", className)}>
      {STEPS.filter(s => s.available(modelId)).map(s => {
        const active = s.id === step;
        return (
          <button key={s.id} type="button" onClick={() => setStep(s.id)} aria-current={active ? "step" : undefined}
            className={cx(
              "inline-flex shrink-0 items-center justify-end gap-3 rounded-full px-6 py-3 text-[15px] transition max-sm:gap-2 max-sm:px-4 max-sm:py-2.5 max-sm:text-sm",
              active ? "bg-white text-ink shadow-[0_8px_30px_rgba(0,0,0,0.06)] text-[17px] font-medium max-sm:text-sm" : "text-neutral-600 hover:text-ink",
            )}>
            {s.label}
            {active && <ArrowRight className="size-4" />}
          </button>
        );
      })}
    </nav>
  );
}

/** Model card used in the Model step. */
export function ModelCard({ id, active, price, onClick }: {
  id: ModelId; active: boolean; price: string; onClick: () => void;
}) {
  const m = MODELS[id];
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={cx("relative flex flex-col items-start gap-2 rounded-2xl border p-3.5 text-left transition",
        active ? "border-ink bg-white" : "border-line/70 hover:border-neutral-400")}>
      {active && <CheckBadge className="absolute right-2.5 top-2.5" />}
      <ShapeIcon id={id} className="size-8 text-ink" />
      <span className="text-sm font-medium">{id}</span>
      <span className="text-xs leading-snug text-muted">{m.shape}</span>
      <span className="text-xs text-neutral-700">from {price}</span>
    </button>
  );
}
