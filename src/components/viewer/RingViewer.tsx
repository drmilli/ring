"use client";

import { ContactShadows, Environment, Lightformer, OrbitControls, useProgress } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { useConfigurator, type CameraView } from "@/lib/configurator/store";
import { RingModel } from "./RingModel";

const TARGET = new THREE.Vector3(0, 0.05, 0);
const DISTANCE = 2.9;

// Camera angles in degrees: polar from straight above, azimuth around the ring
// starting from the front (+Z). The ring's face points up (+Y).
const VIEWS: Record<CameraView, { azimuth: number; polar: number }> = {
  three: { azimuth: 30, polar: 55 },
  face: { azimuth: 0, polar: 30 },
  side: { azimuth: 90, polar: 85 },
  band: { azimuth: 0, polar: 150 }, // from below, onto the outside of the band
  right: { azimuth: 90, polar: 95 }, // onto the outside of the shank
  left: { azimuth: -90, polar: 95 },
};

const rad = THREE.MathUtils.degToRad;
const deg = THREE.MathUtils.radToDeg;

/** Flies the camera to requested views and keeps the store's orbit angles current. */
function CameraRig() {
  const controls = useRef<OrbitControlsImpl>(null);
  const camera = useThree(s => s.camera);
  const autoRotate = useConfigurator(s => s.autoRotate);
  const cameraRequest = useConfigurator(s => s.cameraRequest);
  const orbitCommand = useConfigurator(s => s.orbitCommand);
  const reportOrbit = useConfigurator(s => s.reportOrbit);
  const invalidate = useThree(s => s.invalidate);
  const goal = useRef<THREE.Spherical | null>(null);

  const spherical = (azimuth: number, polar: number, radius?: number) =>
    new THREE.Spherical(radius ?? camera.position.distanceTo(TARGET), rad(polar), rad(azimuth));

  useEffect(() => {
    const v = VIEWS[cameraRequest.view];
    goal.current = spherical(v.azimuth, v.polar, DISTANCE);
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraRequest.id]);

  useEffect(() => { invalidate(); }, [autoRotate, invalidate]);

  useEffect(() => {
    if (orbitCommand.id === 0) return;
    goal.current = null;
    camera.position.setFromSpherical(spherical(orbitCommand.azimuth, orbitCommand.polar)).add(TARGET);
    controls.current?.update();
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orbitCommand.id]);

  // The canvas draws on demand. OrbitControls asks for frames while it is being
  // dragged or settling; the fly-to animation and auto-rotate ask here.
  useFrame((_, dt) => {
    if (!controls.current) return;
    if (goal.current) {
      const cur = new THREE.Spherical().setFromVector3(camera.position.clone().sub(TARGET));
      const g = goal.current;
      // Take the short way round.
      let dTheta = g.theta - cur.theta;
      dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));
      const k = 1 - Math.exp(-dt * 6);
      cur.theta += dTheta * k;
      cur.phi += (g.phi - cur.phi) * k;
      cur.radius += (g.radius - cur.radius) * k;
      camera.position.setFromSpherical(cur).add(TARGET);
      if (Math.abs(dTheta) < 1e-3 && Math.abs(g.phi - cur.phi) < 1e-3) goal.current = null;
    }
    if (goal.current || autoRotate) invalidate();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={TARGET}
      enablePan={false}
      enableDamping
      minDistance={1.6}
      maxDistance={5}
      autoRotate={autoRotate}
      autoRotateSpeed={1.2}
      onStart={() => (goal.current = null)}
      onChange={() => {
        const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(TARGET));
        const azimuth = Math.round(((deg(s.theta) % 360) + 360) % 360);
        const polar = Math.round(deg(s.phi));
        const o = useConfigurator.getState().orbit;
        if (o.azimuth !== azimuth || o.polar !== polar) reportOrbit({ azimuth, polar });
      }}
    />
  );
}

/** Loading badge drawn as page HTML over the canvas (drei's <Html> inside a
 * Suspense fallback unmounts a React root mid-render under React 19). */
function Loader() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center">
      <div className="rounded-full bg-white/80 px-4 py-2 text-sm text-neutral-600 shadow-sm backdrop-blur">
        Loading ring… {Math.round(progress)}%
      </div>
    </div>
  );
}

// Photographed studio environment (CC0, Poly Haven), stored in public/env. Polished
// metal is mostly reflections, so a real studio map is what makes it read as metal.
const ENV_MAP = "/env/studio_small_08.hdr";

function Studio() {
  return (
    // Soft, even studio light: the shop's product photos show bright metal with
    // gentle gradients, not mirror glare and deep black reflections.
    <Environment files={ENV_MAP} environmentIntensity={1.15}>
      {/* A large softbox where the polished face's reflection points from the
          default view, so the face reads bright rather than mirroring a dark wall. */}
      <Lightformer form="rect" intensity={1.1} position={[-2.2, 3.2, -3.6]} target={[0, 0, 0]} scale={[7, 4, 1]} />
      {/* Soft fill from the front and below, so the undersides and the inside of
          the band stay light instead of reflecting a dark floor. */}
      <Lightformer form="rect" intensity={0.7} position={[0, -2.5, 3]} target={[0, 0, 0]} scale={[8, 4, 1]} />
      {/* One narrow dark card for a little contrast down the side of the ring. */}
      <Lightformer form="rect" color="black" intensity={1} position={[4.5, 0.5, 1]} target={[0, 0, 0]} scale={[1.6, 5, 1]} />
      {/* A gentle highlight line along the top, as in the shop photos. */}
      <Lightformer form="rect" intensity={2} position={[0, 4, 1]} rotation-x={Math.PI / 2} scale={[6, 0.8, 1]} />
      <Lightformer form="rect" intensity={1} position={[-4, 1.5, 2]} rotation-y={Math.PI / 2.5} scale={[0.8, 6, 1]} />
    </Environment>
  );
}

export default function RingViewer({ onContextLost }: { onContextLost?: () => void }) {
  const modelId = useConfigurator(s => s.config.modelId);
  const start = VIEWS.three;
  const pos = new THREE.Vector3().setFromSpherical(new THREE.Spherical(DISTANCE, rad(start.polar), rad(start.azimuth))).add(TARGET);
  return (
    <div className="relative h-full w-full">
    <Canvas
      // Draw only when something changes, so an idle page costs the GPU nothing.
      frameloop="demand"
      dpr={[1, 1.5]}
      gl={{ antialias: true, alpha: true }}
      camera={{ fov: 30, position: pos.toArray(), near: 0.05, far: 50 }}
      onCreated={({ gl }) => {
        // A lost GPU context (driver reset, too many tabs) is reported to the
        // wrapper, which swaps in a fallback with a retry button.
        gl.domElement.addEventListener("webglcontextlost", () => onContextLost?.(), { once: true });
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
    >
      <Suspense fallback={null}>
        <Studio />
        <RingModel />
        {/* Baked once per model instead of re-rendered every frame. */}
        <ContactShadows key={modelId} frames={2} position={[0, -0.47, 0]} opacity={0.16} scale={3} blur={3.2} far={1} />
      </Suspense>
      <CameraRig />
    </Canvas>
    <Loader />
    </div>
  );
}
