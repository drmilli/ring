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
/** How the customer has placed the image: zoom 1 = fills the area, x/y as a
 * fraction of the area's width/height, rotation in degrees (clockwise). */
export type ImageAdjust = { zoom: number; x: number; y: number; rotate: number };
const NO_ADJUST: ImageAdjust = { zoom: 1, x: 0, y: 0, rotate: 0 };

// Turning a picture into an engraving mask reads every pixel, so it is done once
// per image, inversion and ink colour; moving or zooming only redraws it.
const MAX_MASK_SIDE = 1600;
const maskCache = new WeakMap<HTMLImageElement, Map<string, HTMLCanvasElement[]>>();

function engravingLayers(img: HTMLImageElement, ink: string, invert: boolean) {
  const key = `${invert}|${ink}`;
  let byKey = maskCache.get(img);
  if (!byKey) maskCache.set(img, (byKey = new Map()));
  const hit = byKey.get(key);
  if (hit) return hit;

  const s = Math.min(1, MAX_MASK_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * s));
  const h = Math.max(1, Math.round(img.naturalHeight * s));
  const mask = document.createElement("canvas");
  mask.width = w;
  mask.height = h;
  const m = mask.getContext("2d", { willReadFrequently: true })!;
  m.drawImage(img, 0, 0, w, h);
  const data = m.getImageData(0, 0, w, h);
  const px = data.data;

  let transparent = 0;
  const histogram = new Uint32Array(256);
  let opaque = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 250) continue;
    const lum = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
    histogram[lum]++;
    opaque++;
  }
  for (let i = 3; i < px.length; i += 4) if (px[i] < 250) transparent++;
  const hasAlpha = transparent > (px.length / 4) * 0.01;

  // Normalize opaque photos against their own tonal range. Phone photos taken
  // indoors often have a narrow, dim range; without this, nearly every pixel
  // becomes solid engraving ink and the detail disappears on the ring.
  const percentile = (fraction: number) => {
    const target = opaque * fraction;
    let count = 0;
    for (let i = 0; i < histogram.length; i++) {
      count += histogram[i];
      if (count >= target) return i / 255;
    }
    return 1;
  };
  const low = percentile(0.04);
  const high = percentile(0.96);
  const span = Math.max(0.25, high - low);

  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3] / 255;
    const lum = (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255;
    // Dark = engraved; normalize the tonal range first so dim photos retain
    // recognizable contours instead of becoming a solid dark patch.
    const normalized = Math.min(1, Math.max(0, (lum - low) / span));
    const dark = Math.min(1, Math.max(0, (0.78 - normalized) / 0.4));
    let cover = hasAlpha ? a : dark;
    if (invert) cover = hasAlpha ? a * (1 - dark) : 1 - dark;
    px[i] = px[i + 1] = px[i + 2] = 255;
    px[i + 3] = Math.round(cover * 255);
  }
  m.putImageData(data, 0, 0);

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
  const layers = [tinted("rgba(255,255,255,0.35)"), tinted(ink)];
  byKey.set(key, layers);
  return layers;
}

export function drawEngravingImage(
  canvas: HTMLCanvasElement,
  size: { width: number; height: number },
  img: HTMLImageElement,
  ink: string,
  invert: boolean,
  cover = false,
  holes: number[][] = [],
  adjust: ImageAdjust = NO_ADJUST,
  /** Quarter turns (+1 clockwise) from the area's UV directions to upright as
   * the customer sees it: the side strips run along the shank. */
  turns = 0,
  /** Share of the area's width and height (u, v) a new picture is fitted to. */
  fitShare: [number, number] = [1, 1],
) {
  canvas.width = Math.max(64, Math.round(size.width * PX_PER_MM));
  canvas.height = Math.max(64, Math.round(size.height * PX_PER_MM));
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Width and height of the area as the customer sees it.
  const [sw, sh] = turns % 2 ? [canvas.height, canvas.width] : [canvas.width, canvas.height];
  const [fu, fv] = fitShare;
  const [fw, fh] = turns % 2 ? [canvas.height * fv, canvas.width * fu] : [canvas.width * fu, canvas.height * fv];
  const fit = cover
    ? Math.max(fw / img.naturalWidth, fh / img.naturalHeight)
    : Math.min((fw * 0.86) / img.naturalWidth, (fh * 0.86) / img.naturalHeight);
  const w = img.naturalWidth * fit * adjust.zoom;
  const h = img.naturalHeight * fit * adjust.zoom;
  const [shadow, inked] = engravingLayers(img, ink, invert);

  const off = Math.max(1, canvas.height * 0.004);
  ctx.save();
  // Move in the customer's view (right, down), turned into the area's directions.
  const a = (turns * Math.PI) / 2;
  const [dx, dy] = [adjust.x * sw, adjust.y * sh];
  ctx.translate(canvas.width / 2 + dx * Math.cos(a) - dy * Math.sin(a), canvas.height / 2 + dx * Math.sin(a) + dy * Math.cos(a));
  ctx.rotate(a + (adjust.rotate * Math.PI) / 180);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(shadow, -w / 2 + off, -h / 2 + off, w, h);
  ctx.drawImage(inked, -w / 2, -h / 2, w, h);
  ctx.restore();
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
