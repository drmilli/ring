"use client";

import { useGLTF } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  INLAYS, STONES, coatingById, finishById, type EngravingZone, type FinishId,
} from "@/data/catalog";
import { useConfigurator } from "@/lib/configurator/store";
import {
  type ImageAdjust, drawEngraving, drawEngravingImage, engravingAreaSize, fontFamily, loadEngravingImage, planarAreaSize,
} from "./engravingTexture";

export const RING_SCALE = 40; // GLB units are metres; 40x makes the ring ~1 unit tall

const modelUrl = (id: string) => `/models/${id}.glb`;

function applyFinish(mat: THREE.MeshPhysicalMaterial, finish: FinishId, dark: boolean) {
  mat.roughness = finishById(finish).roughness + (dark ? 0.04 : 0);
  mat.needsUpdate = true;
}

function useMaterials() {
  return useMemo(() => {
    const metal = () => new THREE.MeshPhysicalMaterial({ metalness: 1, envMapIntensity: 1.0 });
    const engraving = () =>
      new THREE.MeshStandardMaterial({
        transparent: true, depthWrite: false, roughness: 0.6, metalness: 0.3,
        polygonOffset: true, polygonOffsetFactor: -4, side: THREE.DoubleSide,
      });
    return {
      face: metal(),
      shank: metal(),
      // A design stripe on some bands (UN-0085): always matte, in the chosen metal.
      stripe: metal(),
      // Polished onyx: a black base with a clear, slightly subdued reflection so it
      // stays black against the bright studio.
      inlay: new THREE.MeshPhysicalMaterial({
        roughness: 0.12, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.08,
        specularIntensity: 0.35, envMapIntensity: 0.45,
      }),
      // Faceted stones as bright mirrors. Real refraction (transmission) costs a
      // full extra render pass every frame, too much for weaker graphics chips.
      stone: new THREE.MeshStandardMaterial({ metalness: 0.85, roughness: 0.02, envMapIntensity: 2.2 }),
      engraving: { face: engraving(), band: engraving(), left: engraving(), right: engraving() } as Record<EngravingZone, THREE.MeshStandardMaterial>,
      // Uploaded face images cover the whole face (EngravingArea_FaceImage).
      faceImage: engraving(),
    };
  }, []);
}

type FaceImage = ({ url: string; invert: boolean } & ImageAdjust) | null | undefined;

/** Keeps an engraving area's canvas texture in sync with its text and font, or its image. */
function useEngravingTexture(
  mesh: THREE.Mesh | undefined, mat: THREE.MeshStandardMaterial,
  text: string, fontId: string, ink: string, invalidate: () => void, image?: FaceImage,
  fullFace = false, turns = 0,
) {
  const [canvas] = useState(() => (typeof document === "undefined" ? null : document.createElement("canvas")));
  // The last image loaded, so moving or zooming it redraws at once without reloading.
  const loaded = useRef<{ url: string; img: HTMLImageElement } | null>(null);
  const texture = useMemo(() => {
    if (!canvas) return null;
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false; // match glTF UV convention
    t.anisotropy = 8;
    return t;
  }, [canvas]);
  const holes = useMemo(() => (mesh?.userData.holes as number[][] | undefined) ?? [], [mesh]);
  // Areas that are not a plain strip (the sides) carry their size in the model.
  const size = useMemo(() => {
    if (!mesh) return null;
    const given = mesh.userData.sizeMm as [number, number] | undefined;
    if (given) return { width: given[0], height: given[1] };
    return fullFace ? planarAreaSize(mesh.geometry) : engravingAreaSize(mesh.geometry);
  }, [mesh, fullFace]);
  const fitShare = useMemo(() => (mesh?.userData.fit as [number, number] | undefined) ?? [1, 1], [mesh]) as [number, number];

  useEffect(() => {
    if (!canvas || !texture || !size) return;
    let cancelled = false;
    const family = fontFamily(fontId);
    const imageUrl = image?.url;
    const invert = Boolean(image?.invert);
    const adjust = { zoom: image?.zoom ?? 1, x: image?.x ?? 0, y: image?.y ?? 0, rotate: image?.rotate ?? 0 };
    const draw = (img?: HTMLImageElement) => {
      if (cancelled) return;
      const [w, h] = [canvas.width, canvas.height];
      if (img) drawEngravingImage(canvas, size, img, ink, invert, fullFace, holes, adjust, turns, fitShare);
      else drawEngraving(canvas, size, imageUrl ? "" : text, family, ink);
      // A different model has a different area size; the GPU texture must be
      // reallocated rather than updated in place.
      if (canvas.width !== w || canvas.height !== h) texture.dispose();
      texture.needsUpdate = true;
      mat.map = texture;
      mat.visible = Boolean(img) || (!imageUrl && text.trim().length > 0);
      mat.needsUpdate = true;
      invalidate(); // the viewer only draws on demand
    };
    if (imageUrl && loaded.current?.url === imageUrl) {
      draw(loaded.current.img);
    } else if (imageUrl) {
      draw(); // clear any previous text while the image loads
      loadEngravingImage(imageUrl).then(img => { loaded.current = { url: imageUrl, img }; draw(img); }).catch(() => {});
    } else {
      draw();
      // Redraw once the web font has loaded, in case the first draw used a fallback.
      document.fonts.load(`48px ${family}`, text || "A").then(() => draw()).catch(() => {});
    }
    return () => { cancelled = true; };
  }, [canvas, texture, size, holes, text, fontId, ink, mat, invalidate, image?.url, image?.invert, image?.zoom, image?.x, image?.y, image?.rotate, fullFace, turns, fitShare]);
}

export function RingModel() {
  const config = useConfigurator(s => s.config);
  const { scene } = useGLTF(modelUrl(config.modelId));
  const mats = useMaterials();
  // The canvas renders on demand; material changes made here must ask for a frame.
  const invalidate = useThree(s => s.invalidate);

  const { root, areas } = useMemo(() => {
    const root = scene.clone(true);
    const areas: Partial<Record<EngravingZone | "faceImage", THREE.Mesh>> = {};
    root.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      switch (o.name) {
        case "Face": o.material = mats.face; break;
        case "Shank": o.material = mats.shank; break;
        case "Shank_Stripe": o.material = mats.stripe; break;
        case "Inlay": o.material = mats.inlay; break;
        case "Stones": o.material = mats.stone; break;
        case "EngravingArea_Face": o.material = mats.engraving.face; areas.face = o; break;
        case "EngravingArea_Band": o.material = mats.engraving.band; areas.band = o; break;
        case "EngravingArea_Left": o.material = mats.engraving.left; areas.left = o; break;
        case "EngravingArea_Right": o.material = mats.engraving.right; areas.right = o; break;
        case "EngravingArea_FaceImage": o.material = mats.faceImage; areas.faceImage = o; break;
      }
    });
    return { root, areas };
  }, [scene, mats]);

  const coating = coatingById(config.coatingId);
  const dark = coating.family === "ruthenium";
  useEffect(() => {
    for (const m of [mats.face, mats.shank, mats.stripe]) m.color.set(coating.pbr);
    applyFinish(mats.face, config.finish, dark);
    applyFinish(mats.shank, config.finish, dark);
    applyFinish(mats.stripe, "matte", dark);
    invalidate();
  }, [mats, coating.pbr, config.finish, dark, invalidate]);

  useEffect(() => {
    mats.inlay.color.set(INLAYS.find(i => i.id === config.inlayId)?.color ?? "#000");
    mats.stone.color.set(STONES.find(s => s.id === config.stoneId)?.color ?? "#fff");
    invalidate();
  }, [mats, config.inlayId, config.stoneId, invalidate]);

  // Engraving cuts through the plating: dark ink on light metals, light on black.
  const ink = dark ? "rgba(205,205,205,0.92)" : "rgba(52,44,32,0.88)";
  // An uploaded face image covers the whole face when the model has a full-face
  // area; face text stays in the smaller centred area.
  const face = config.engraving.face;
  const fullFace = Boolean(areas.faceImage);
  useEngravingTexture(areas.face, mats.engraving.face, fullFace && face.image?.url ? "" : face.text, face.font, ink, invalidate,
    fullFace ? undefined : face.image);
  useEngravingTexture(areas.faceImage, mats.faceImage, "", face.font, ink, invalidate, face.image, true);
  useEngravingTexture(areas.band, mats.engraving.band, config.engraving.band.text, config.engraving.band.font, ink, invalidate);
  // Side images stand upright when the ring is seen from that side (head up).
  useEngravingTexture(areas.left, mats.engraving.left, "", "serif", ink, invalidate, config.engraving.left.image, false, -1);
  useEngravingTexture(areas.right, mats.engraving.right, "", "serif", ink, invalidate, config.engraving.right.image, false, 1);

  return <primitive object={root} scale={RING_SCALE} />;
}
