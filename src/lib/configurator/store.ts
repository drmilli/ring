"use client";

import { create } from "zustand";
import { MODELS, type EngravingZone, type FinishId, type ModelId } from "@/data/catalog";
import { DEFAULT_CONFIGURATION, defaultsFor, type RingConfiguration } from "./configuration";

export type StepId = "model" | "metal" | "inlay" | "stones" | "engraving" | "size";

export const STEPS: { id: StepId; label: string; available: (m: ModelId) => boolean }[] = [
  { id: "model", label: "Model", available: () => true },
  { id: "metal", label: "Precious Metals", available: () => true },
  { id: "inlay", label: "Inlay", available: m => MODELS[m].hasInlay },
  { id: "stones", label: "Stone Settings", available: m => MODELS[m].hasStones },
  { id: "engraving", label: "Engraving", available: () => true },
  { id: "size", label: "Ring Size", available: () => true },
];

export type CameraView = "three" | "face" | "side" | "inside";

interface ConfiguratorState {
  config: RingConfiguration;
  step: StepId;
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
  setFinish: (zone: "face" | "shank", f: FinishId) => void;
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
  step: "model",
  engravingZone: "face",
  cameraRequest: { view: "three", id: 0 },
  autoRotate: false,
  orbit: { azimuth: 30, polar: 55 },
  orbitCommand: { azimuth: 30, polar: 55, id: 0 },

  setStep: step => {
    set({ step });
    if (step === "engraving") get().requestView(get().engravingZone === "face" ? "face" : "inside");
    else if (step === "stones" || step === "inlay") get().requestView("face");
    else get().requestView("three");
  },
  setModel: modelId =>
    set(s => {
      // Keep the customer's coating, size and engraving; reset what the new model
      // does not support (docs.md section 7).
      const config = defaultsFor(modelId, s.config);
      const zone = MODELS[modelId].engravingZones.includes(s.engravingZone) ? s.engravingZone : "inner";
      const step = STEPS.find(x => x.id === s.step)!.available(modelId) ? s.step : "model";
      return { config, engravingZone: zone, step };
    }),
  setCoating: coatingId => set(s => ({ config: { ...s.config, coatingId } })),
  setFinish: (zone, f) => set(s => ({ config: { ...s.config, finish: { ...s.config.finish, [zone]: f } } })),
  setInlay: inlayId => set(s => ({ config: { ...s.config, inlayId } })),
  setStone: stoneId => set(s => ({ config: { ...s.config, stoneId } })),
  setSize: size => set(s => ({ config: { ...s.config, size } })),
  setEngravingZone: engravingZone => {
    set({ engravingZone });
    get().requestView(engravingZone === "face" ? "face" : "inside");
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
  load: config => set({ config, step: "model" }),
  reset: () => {
    set({ config: DEFAULT_CONFIGURATION, step: "model", engravingZone: "face" });
    get().requestView("three");
  },
}));
