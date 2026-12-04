import * as THREE from "three";
import { ENGRAVING_FONTS } from "@/data/catalog";

const PX_PER_MM = 80;

/** Size in mm of an engraving area mesh, measured along its UV axes. */
export function engravingAreaSize(geometry: THREE.BufferGeometry) {
  const pos = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  // Walk the row of vertices with v = 0 in u order: its length is the area's
  // width (an arc for the inner band). Height is the distance from v=0 to v=1.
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
