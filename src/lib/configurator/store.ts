"use client";

import { create } from "zustand";
import { MODELS, type EngravingZone, type FinishId, type ModelId } from "@/data/catalog";
import { DEFAULT_CONFIGURATION, defaultsFor, type RingConfiguration } from "./configuration";

export type StepId = "model" | "metal" | "inlay" | "stones" | "engraving" | "size";

export const STEPS: { id: StepId; label: string; available: (m: ModelId) => boolean }[] = [
  { id: "size", label: "Ringgröße", available: () => true },
  { id: "model", label: "Siegelring", available: () => true },
  { id: "inlay", label: "Einlage", available: m => MODELS[m].hasInlay },
  { id: "stones", label: "Steinbesatz", available: m => MODELS[m].hasStones },
  { id: "engraving", label: "Gravur", available: () => true },
  { id: "metal", label: "Beschichtung", available: () => true },
];

export type CameraView = "three" | "face" | "side" | "band" | "left" | "right";

interface ConfiguratorState {
  config: RingConfiguration;
  step: StepId;
  modelSelected: boolean;
  engravingZone: EngravingZone;
  /** Bumped to ask the viewer to fly to a camera view. */
  cameraRequest: { view: CameraView; id: number };
  autoRotate: boolean;
  /** Current camera angles in degrees, reported by the viewer for the scrubbers. */
  orbit: { azimuth: number; polar: number };
  /** Bumped to set the camera angles directly (the rotation scrubbers). */
  orbitCommand: { azimuth: number; polar: number; id: number };

  setStep: (s: StepId) => void;
  setModel: (m: ModelId) => void;
  setCoating: (id: string) => void;
  setFinish: (f: FinishId) => void;
  setInlay: (id: string) => void;
  setStone: (id: string) => void;
  setSize: (s: number) => void;
  setEngravingZone: (z: EngravingZone) => void;
  setEngraving: (z: EngravingZone, patch: Partial<RingConfiguration["engraving"]["face"]>) => void;
  requestView: (v: CameraView) => void;
  toggleAutoRotate: () => void;
  reportOrbit: (o: { azimuth: number; polar: number }) => void;
  commandOrbit: (o: Partial<{ azimuth: number; polar: number }>) => void;
  load: (c: RingConfiguration) => void;
  reset: () => void;
}

export const useConfigurator = create<ConfiguratorState>((set, get) => ({
  config: DEFAULT_CONFIGURATION,
  step: "size",
  modelSelected: false,
  engravingZone: "face",
  cameraRequest: { view: "three", id: 0 },
  autoRotate: false,
  orbit: { azimuth: 30, polar: 55 },
  orbitCommand: { azimuth: 30, polar: 55, id: 0 },

  setStep: step => {
    // Size and ring selection precede customization, including header shortcuts.
    if (step !== "size" && step !== "model" && !get().modelSelected) return;
    // After choosing a ring the other rings stay out of sight.
    if (step === "model" && get().modelSelected) return;
    if (!STEPS.find(s => s.id === step)?.available(get().config.modelId)) return;
    set({ step });
    if (step === "engraving") get().requestView(get().engravingZone);
    else if (step === "stones" || step === "inlay") get().requestView("face");
    else get().requestView("three");
  },
  setModel: modelId => {
    // The model chooser is reached after the customer confirms their size.
    if (get().step !== "model") return;
    const config = defaultsFor(modelId, get().config);
    const engravingZone = MODELS[modelId].engravingZones.includes(get().engravingZone) ? get().engravingZone : "band";
    set({ config, engravingZone, modelSelected: true });
    const next = STEPS.slice(2).find(s => s.available(modelId))!;
    get().setStep(next.id);
  },
  setCoating: coatingId => set(s => ({ config: { ...s.config, coatingId } })),
  setFinish: finish => set(s => ({ config: { ...s.config, finish } })),
  setInlay: inlayId => set(s => ({ config: { ...s.config, inlayId } })),
  setStone: stoneId => set(s => ({ config: { ...s.config, stoneId } })),
  setSize: size => set(s => ({ config: { ...s.config, size } })),
  setEngravingZone: engravingZone => {
    set({ engravingZone });
    get().requestView(engravingZone);
  },
  setEngraving: (zone, patch) =>
    set(s => ({
      config: {
        ...s.config,
        engraving: { ...s.config.engraving, [zone]: { ...s.config.engraving[zone], ...patch } },
      },
    })),
  requestView: view => set(s => ({ cameraRequest: { view, id: s.cameraRequest.id + 1 } })),
  toggleAutoRotate: () => set(s => ({ autoRotate: !s.autoRotate })),
  reportOrbit: orbit => set({ orbit }),
  commandOrbit: o =>
    set(s => ({
      orbitCommand: { ...s.orbit, ...o, id: s.orbitCommand.id + 1 },
      orbit: { ...s.orbit, ...o },
    })),
  load: config => {
    set({ config, modelSelected: true });
    get().setStep("engraving");
  },
  reset: () => {
    set({ config: DEFAULT_CONFIGURATION, step: "size", modelSelected: false, engravingZone: "face" });
    get().requestView("three");
  },
}));
