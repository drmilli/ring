"use client";

import { ImageUp, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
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

/** Upload, preview, invert and remove the image engraved on the face. */
export function FaceImageUpload() {
  const image = useConfigurator(s => s.config.engraving.face.image);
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
      setEngraving("face", { image: { url: json.url, invert: false }, text: "" });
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
      <input ref={input} type="file" accept={ACCEPT} className="sr-only" aria-label="Bild für den Kopf hochladen"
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
          <button type="button" aria-label="Bild entfernen" onClick={() => setEngraving("face", { image: null })}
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
          <span className="text-xs text-muted">PNG, JPG oder WebP. Klicken oder Datei hierher ziehen.</span>
        </button>
      )}

      {image && (
        <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-sm">
          <input type="checkbox" checked={image.invert} className="size-4 accent-[var(--color-ink)]"
            onChange={e => setEngraving("face", { image: { ...image, invert: e.target.checked } })} />
          Invertieren (helle Bereiche gravieren)
        </label>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      <p className="mt-3 text-xs leading-relaxed text-muted">
        Am besten eignen sich Logos, Wappen und Monogramme mit klaren, dunklen Formen auf weißem oder transparentem Hintergrund.
        Unsere Werkstatt prüft jedes Bild vor der Gravur.
      </p>
    </div>
  );
}
