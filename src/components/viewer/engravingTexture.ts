import * as THREE from "three";
import { ENGRAVING_FONTS } from "@/data/catalog";

const PX_PER_MM = 80;

/** Size in mm of a flat engraving area (EngravingArea_FaceImage): its extent
 * across (x) and along (z) the finger, which its UVs span. */
export function planarAreaSize(geometry: THREE.BufferGeometry) {
  geometry.computeBoundingBox();
  const b = geometry.boundingBox!;
  return { width: (b.max.x - b.min.x) * 1000, height: (b.max.z - b.min.z) * 1000 };
}

/** Size in mm of an engraving area mesh, measured along its UV axes. */
export function engravingAreaSize(geometry: THREE.BufferGeometry) {
  const pos = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  // Walk the row of vertices with v = 0 in u order: its length is the area's
  // width (an arc around the band). Height is the distance from v=0 to v=1.
  const row: { u: number; p: THREE.Vector3 }[] = [];
  let height = 0;
  for (let i = 0; i < uv.count; i++) {
    if (uv.getY(i) < 1e-4) row.push({ u: uv.getX(i), p: new THREE.Vector3().fromBufferAttribute(pos, i) });
  }
  row.sort((a, b) => a.u - b.u);
  let width = 0;
  for (let i = 1; i < row.length; i++) width += row[i].p.distanceTo(row[i - 1].p);
  for (let i = 0; i < uv.count; i++) {
    if (uv.getY(i) > 1 - 1e-4 && uv.getX(i) < 1e-4) {
      height = new THREE.Vector3().fromBufferAttribute(pos, i).distanceTo(row[0].p);
    }
  }
  return { width: width * 1000, height: height * 1000 }; // metres -> mm
}

export function fontFamily(fontId: string) {
  const cssVar = ENGRAVING_FONTS.find(f => f.id === fontId)?.cssVar ?? ENGRAVING_FONTS[0].cssVar;
  return getComputedStyle(document.body).getPropertyValue(cssVar).trim() || "serif";
}

/**
 * Draws engraving text into a canvas sized to the area. Canvas top-left maps to
 * UV (0,0), which the models place at the far-left corner of the area as seen
 * from the default front view, so the text reads normally from the front.
 */
export function drawEngraving(
  canvas: HTMLCanvasElement,
  size: { width: number; height: number },
  text: string,
  family: string,
  ink: string,
) {
  canvas.width = Math.max(64, Math.round(size.width * PX_PER_MM));
  canvas.height = Math.max(64, Math.round(size.height * PX_PER_MM));
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!text.trim()) return;

  let px = canvas.height * 0.62;
  ctx.font = `${px}px ${family}`;
  const maxWidth = canvas.width * 0.88;
  const measured = ctx.measureText(text).width;
  if (measured > maxWidth) px *= maxWidth / measured;
  ctx.font = `${px}px ${family}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const x = canvas.width / 2;
  const y = canvas.height / 2;
  // A faint highlight under the ink suggests a cut edge.
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fillText(text, x + px * 0.03, y + px * 0.04);
  ctx.fillStyle = ink;
  ctx.fillText(text, x, y);
}

// ------------------------------------------------------------ face images

/** Images uploaded in this session, keyed by their stored URL, so the preview
 * appears at once without downloading the image back from the server. */
const localPreviews = new Map<string, string>();
const loaded = new Map<string, Promise<HTMLImageElement>>();

export function registerLocalPreview(url: string, objectUrl: string) {
  localPreviews.set(url, objectUrl);
}

export function loadEngravingImage(url: string): Promise<HTMLImageElement> {
  let p = loaded.get(url);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous"; // cdn.shopify.com images must be readable by the canvas
      img.onload = () => resolve(img);
      img.onerror = () => { loaded.delete(url); reject(new Error("Could not load the engraving image")); };
      img.src = localPreviews.get(url) ?? url;
    });
    loaded.set(url, p);
  }
  return p;
}

/**
 * Draws an uploaded image as an engraving, turned into a mask in the engraving
 * ink. With `cover` the image fills the whole area, cropped at its edges (the
 * full-face area, which the face's own outline then trims); otherwise it is
 * fitted inside the area with a margin. Images with transparency engrave
 * their visible shapes; opaque images engrave their dark parts (a dark logo on a
 * white background works as expected). `invert` swaps engraved and plain parts.
 */
export function drawEngravingImage(
  canvas: HTMLCanvasElement,
  size: { width: number; height: number },
  img: HTMLImageElement,
  ink: string,
  invert: boolean,
  cover = false,
  holes: number[][] = [],
) {
  canvas.width = Math.max(64, Math.round(size.width * PX_PER_MM));
  canvas.height = Math.max(64, Math.round(size.height * PX_PER_MM));
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const scale = cover
    ? Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight)
    : Math.min((canvas.width * 0.86) / img.naturalWidth, (canvas.height * 0.86) / img.naturalHeight);
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const mask = document.createElement("canvas");
  mask.width = w;
  mask.height = h;
  const m = mask.getContext("2d", { willReadFrequently: true })!;
  m.drawImage(img, 0, 0, w, h);
  const data = m.getImageData(0, 0, w, h);
  const px = data.data;

  let transparent = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 250) transparent++;
  const hasAlpha = transparent > (px.length / 4) * 0.01;

  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3] / 255;
    const lum = (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255;
    // Dark = engraved; a soft threshold keeps paper-white backgrounds clean.
    const dark = Math.min(1, Math.max(0, (0.78 - lum) / 0.4));
    let cover = hasAlpha ? a : dark;
    if (invert) cover = hasAlpha ? a * (1 - dark) : 1 - dark;
    px[i] = px[i + 1] = px[i + 2] = 255;
    px[i + 3] = Math.round(cover * 255);
  }
  m.putImageData(data, 0, 0);

  const x = Math.round((canvas.width - w) / 2);
  const y = Math.round((canvas.height - h) / 2);
  const tinted = (color: string) => {
    const t = document.createElement("canvas");
    t.width = w;
    t.height = h;
    const tc = t.getContext("2d")!;
    tc.drawImage(mask, 0, 0);
    tc.globalCompositeOperation = "source-in";
    tc.fillStyle = color;
    tc.fillRect(0, 0, w, h);
    return t;
  };
  // Same look as engraved text: a faint highlight under the ink suggests a cut edge.
  const off = Math.max(1, canvas.height * 0.004);
  ctx.drawImage(tinted("rgba(255,255,255,0.35)"), x + off, y + off);
  ctx.drawImage(tinted(ink), x, y);
  // Leave stones set in the face clear: [u0, v0, u1, v1] rectangles in UV units.
  ctx.globalCompositeOperation = "destination-out";
  for (const [u0, v0, u1, v1] of holes) {
    const [hx, hy, hw, hh] = [u0 * canvas.width, v0 * canvas.height, (u1 - u0) * canvas.width, (v1 - v0) * canvas.height];
    ctx.beginPath();
    ctx.roundRect(hx, hy, hw, hh, Math.min(hw, hh) * 0.2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";
}
