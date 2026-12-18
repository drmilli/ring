"use client";

import { ImageUp, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { IMAGE_ZOOM, NEW_FACE_IMAGE, type FaceImageConfig, type ImageZone } from "@/lib/configurator/configuration";
import { useConfigurator } from "@/lib/configurator/store";
import { registerLocalPreview } from "@/components/viewer/engravingTexture";
import { cx } from "@/components/ui";

const ACCEPT = "image/png,image/jpeg,image/webp";
const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const MAX_SIDE = 1200; // plenty for a ~17 mm face at engraving resolution

/** Scales the picture down and re-encodes it as PNG, which also drops camera metadata. */
async function preparePng(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error("encode"))), "image/png"));
}

/** Upload, place, invert and remove the image engraved on the face or a side. */
export function FaceImageUpload({ zone = "face" }: { zone?: ImageZone }) {
  const image = useConfigurator(s => s.config.engraving[zone].image);
  const setEngraving = useConfigurator(s => s.setEngraving);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; src: string; name: string } | null>(null);

  async function upload(file: File) {
    setError(null);
    if (!ACCEPT.split(",").includes(file.type)) return setError("Bitte wählen Sie ein PNG-, JPG- oder WebP-Bild.");
    if (file.size > MAX_INPUT_BYTES) return setError("Das Bild ist zu groß (höchstens 15 MB).");
    setBusy(true);
    try {
      const png = await preparePng(file).catch(() => { throw new Error("Die Datei konnte nicht als Bild gelesen werden."); });
      const body = new FormData();
      body.append("image", png, "engraving.png");
      const res = await fetch("/api/engraving-image", { method: "POST", body });
      const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !json.url) throw new Error(json.error ?? "Das Bild konnte nicht hochgeladen werden.");
      const src = URL.createObjectURL(png);
      registerLocalPreview(json.url, src);
      setPreview({ url: json.url, src, name: file.name });
      setEngraving(zone, { image: { url: json.url, ...NEW_FACE_IMAGE }, text: "" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Das Bild konnte nicht hochgeladen werden.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const thumb = image && preview?.url === image.url ? preview.src : image?.url;

  return (
    <div>
      <input ref={input} type="file" accept={ACCEPT} className="sr-only" aria-label={`Bild hochladen: ${zone === "face" ? "Kopf" : zone === "left" ? "linke Seite" : "rechte Seite"}`}
        onChange={e => { const f = e.target.files?.[0]; if (f) upload(f); }} />

      {image ? (
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- user upload, not a static asset */}
          <img src={thumb} alt="Ihr Gravurbild"
            className={cx("size-16 shrink-0 rounded-xl border border-line bg-neutral-50 object-contain p-1", image.invert && "invert")} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{preview?.url === image.url ? preview.name : "Ihr Bild"}</p>
            <button type="button" onClick={() => input.current?.click()} disabled={busy}
              className="mt-1 text-sm text-muted underline-offset-2 hover:text-ink hover:underline">
              {busy ? "Wird hochgeladen…" : "Ersetzen"}
            </button>
          </div>
          <button type="button" aria-label="Bild entfernen" onClick={() => setEngraving(zone, { image: null })}
            className="grid size-9 place-items-center rounded-full text-muted hover:bg-neutral-100 hover:text-ink">
            <Trash2 className="size-4" />
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => input.current?.click()} disabled={busy}
          onDragOver={e => e.preventDefault()}
          onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) upload(f); }}
          className="flex w-full flex-col items-center gap-2 rounded-2xl border border-dashed border-neutral-300 bg-white px-4 py-6 text-center transition hover:border-ink disabled:opacity-60">
          <ImageUp className="size-6 text-muted" />
          <span className="text-[15px] font-medium">{busy ? "Wird hochgeladen…" : "Bild hochladen"}</span>
          <span className="text-xs text-muted">PNG, JPG oder WebP</span>
        </button>
      )}

      {image && <ImagePlacementPreview src={thumb} image={image} zone={zone} />}
      {image && <ImageAdjustments image={image} onChange={patch => setEngraving(zone, { image: { ...image, ...patch } })} />}

      {image && (
        <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-sm">
          <input type="checkbox" checked={image.invert} className="size-4 accent-[var(--color-ink)]"
            onChange={e => setEngraving(zone, { image: { ...image, invert: e.target.checked } })} />
          Invertieren (helle Bereiche gravieren)
        </label>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      {!image && <p className="mt-3 text-xs text-muted">Am besten: dunkles Motiv auf hellem Hintergrund.</p>}
    </div>
  );
}

/** A live, bright source preview makes placement changes understandable before
 * the customer has to inspect the much smaller engraved result on the model. */
function ImagePlacementPreview({ src, image, zone }: { src?: string; image: FaceImageConfig; zone: ImageZone }) {
  return (
    <div className="mt-3 rounded-2xl border border-line bg-neutral-100/95 p-3 shadow-sm backdrop-blur-sm max-sm:sticky max-sm:top-2 max-sm:z-20 max-sm:-mx-2 max-sm:mt-2 max-sm:px-2 max-sm:py-2">
      <div className="mb-2 flex items-center justify-between text-xs text-muted">
        <span>Vorschau</span><span>Position auf der {zone === "face" ? "Kopfseite" : "Ringseite"}</span>
      </div>
      <div className={cx(
        "relative mx-auto grid h-28 w-full max-w-56 place-items-center overflow-hidden border border-neutral-400/70 bg-[linear-gradient(45deg,#dedede_25%,transparent_25%,transparent_75%,#dedede_75%),linear-gradient(45deg,#dedede_25%,transparent_25%,transparent_75%,#dedede_75%)] bg-[length:16px_16px] bg-[position:0_0,8px_8px] max-sm:h-20",
        zone === "face" ? "rounded-full" : "rounded-[45%]",
      )}>
        {src && <img src={src} alt="Vorschau Ihres Gravurbilds" className="max-h-full max-w-full object-contain"
          style={{
            filter: image.invert ? "invert(1) brightness(1.15) contrast(1.15)" : "brightness(1.15) contrast(1.15)",
            transform: `translate(${image.x * 100}%, ${image.y * 100}%) scale(${image.zoom}) rotate(${image.rotate}deg)`,
          }} />}
      </div>
    </div>
  );
}

function AdjustSlider({ label, value, min, max, step, format, onChange }: {
  label: string; value: number; min: number; max: number; step: number;
  format: (v: number) => string; onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 flex justify-between text-xs text-muted">
        <span>{label}</span><span className="tabular-nums text-ink">{format(value)}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="h-6 w-full cursor-pointer accent-[var(--color-ink)]" />
    </label>
  );
}

const percent = (v: number) => `${Math.round(v * 100)} %`;
// Keep the angle within -180..180 after a quarter turn.
const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** Size, position and rotation of the image on the face. */
function ImageAdjustments({ image, onChange }: {
  image: FaceImageConfig; onChange: (patch: Partial<FaceImageConfig>) => void;
}) {
  const adjusted = image.zoom !== 1 || image.x !== 0 || image.y !== 0 || image.rotate !== 0;
  return (
    <div className="mt-3 rounded-2xl border border-line bg-white p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs uppercase tracking-wider text-muted">Bild anpassen</p>
        <button type="button" disabled={!adjusted} onClick={() => onChange({ zoom: 1, x: 0, y: 0, rotate: 0 })}
          className="text-xs text-muted underline-offset-2 hover:text-ink hover:underline disabled:opacity-40 disabled:hover:no-underline">
          Zurücksetzen
        </button>
      </div>
      <div className="space-y-2.5">
        <AdjustSlider label="Größe" value={image.zoom} min={IMAGE_ZOOM.min} max={IMAGE_ZOOM.max} step={0.01}
          format={percent} onChange={zoom => onChange({ zoom })} />
        <AdjustSlider label="Links / Rechts" value={image.x} min={-0.5} max={0.5} step={0.005}
          format={percent} onChange={x => onChange({ x })} />
        <AdjustSlider label="Oben / Unten" value={image.y} min={-0.5} max={0.5} step={0.005}
          format={percent} onChange={y => onChange({ y })} />
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <AdjustSlider label="Drehung" value={image.rotate} min={-180} max={180} step={1}
              format={v => `${Math.round(v)}°`} onChange={rotate => onChange({ rotate })} />
          </div>
          <button type="button" aria-label="90° nach links drehen" title="90° nach links drehen"
            onClick={() => onChange({ rotate: wrap(image.rotate - 90) })}
            className="grid size-8 place-items-center rounded-full border border-line hover:border-neutral-400">
            <RotateCcw className="size-4" />
          </button>
          <button type="button" aria-label="90° nach rechts drehen" title="90° nach rechts drehen"
            onClick={() => onChange({ rotate: wrap(image.rotate + 90) })}
            className="grid size-8 place-items-center rounded-full border border-line hover:border-neutral-400">
            <RotateCw className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
