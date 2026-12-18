"use client";

import { Maximize2, Pause, Play, ScanLine } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { decodeConfiguration } from "@/lib/configurator/configuration";
import type { PriceTable } from "@/lib/configurator/pricing";
import { useConfigurator } from "@/lib/configurator/store";
import { IconButton } from "@/components/ui";
import { SafeViewer } from "@/components/viewer/SafeViewer";
import { BottomBar, Toast } from "./BottomBar";
import { SelectedRing, Scrubber, StepMenu } from "./controls";
import { EngravingPanel, InlayPanel, MetalPanel, ModelPanel, SizePanel, StonePanel } from "./panels";


function ViewerTools({ stage }: { stage: React.RefObject<HTMLDivElement | null> }) {
  const autoRotate = useConfigurator(s => s.autoRotate);
  const toggleAutoRotate = useConfigurator(s => s.toggleAutoRotate);
  const requestView = useConfigurator(s => s.requestView);
  return (
    <div className="absolute left-0 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-3 max-lg:top-2 max-lg:translate-y-0 max-sm:gap-2 max-sm:[&>button]:size-10">
      <IconButton aria-label="Ansicht zurücksetzen" title="Ansicht zurücksetzen" onClick={() => requestView("three")}>
        <ScanLine className="size-5" strokeWidth={1.6} />
      </IconButton>
      <IconButton aria-label={autoRotate ? "Drehung stoppen" : "Automatisch drehen"} title="Automatisch drehen"
        aria-pressed={autoRotate} onClick={toggleAutoRotate}>
        {autoRotate ? <Pause className="size-5" strokeWidth={1.6} /> : <Play className="size-5" strokeWidth={1.6} />}
      </IconButton>
      <IconButton aria-label="Vollbild" title="Vollbild"
        onClick={() => (document.fullscreenElement ? document.exitFullscreen() : stage.current?.requestFullscreen())}>
        <Maximize2 className="size-5" strokeWidth={1.6} />
      </IconButton>
    </div>
  );
}

function OrbitScrubbers() {
  const orbit = useConfigurator(s => s.orbit);
  const commandOrbit = useConfigurator(s => s.commandOrbit);
  return (
    <>
      <div className="absolute bottom-2 left-1/2 z-10 -translate-x-1/2">
        <Scrubber orientation="horizontal" label="Ring drehen" min={0} max={360}
          value={orbit.azimuth} onChange={azimuth => commandOrbit({ azimuth })} />
      </div>
      <div className="absolute right-2 top-1/2 z-10 -translate-y-1/2 max-lg:hidden">
        <Scrubber orientation="vertical" label="Ring kippen" min={5} max={150}
          value={orbit.polar} onChange={polar => commandOrbit({ polar })} />
      </div>
    </>
  );
}

function ActivePanel({ prices }: { prices: PriceTable }) {
  const step = useConfigurator(s => s.step);
  switch (step) {
    case "model": return <ModelPanel />;
    case "metal": return <MetalPanel prices={prices} />;
    case "inlay": return <InlayPanel />;
    case "stones": return <StonePanel />;
    case "engraving": return <EngravingPanel />;
    case "size": return <SizePanel />;
  }
}

const DESKTOP = "(min-width: 1024px)";
/** True on wide screens, where the panels live in the right-hand column. */
function useIsDesktop() {
  return useSyncExternalStore(
    cb => { const m = matchMedia(DESKTOP); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => matchMedia(DESKTOP).matches,
    () => true,
  );
}

export function Configurator({ prices }: { prices: PriceTable }) {
  const stage = useRef<HTMLDivElement>(null);
  const desktop = useIsDesktop();
  const load = useConfigurator(s => s.load);
  const modelSelected = useConfigurator(s => s.modelSelected);
  const step = useConfigurator(s => s.step);

  // Open a shared design from ?c=...
  useEffect(() => {
    const code = new URLSearchParams(location.search).get("c");
    const config = code && decodeConfiguration(code);
    if (config) load(config);
  }, [load]);

  return (
    <main id="configurator" className="grid gap-4 px-3 pb-4 pt-5 max-lg:pb-56 max-sm:gap-3 max-sm:pt-3 sm:px-4 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_430px]">
      <div className="flex min-w-0 flex-col gap-4 max-sm:gap-3">
        {prices.source === "unavailable" && (
          <p role="alert" className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
            Preise sind momentan nicht verfügbar. Sie können weiter gestalten.
            {" "}<a href="/" className="underline">Preise erneut laden</a>
          </p>
        )}
        <SelectedRing />

        <div className="flex h-[min(56svh,460px)] min-h-[300px] gap-2 lg:h-auto lg:min-h-[540px] lg:flex-1">
          <div ref={stage} className="relative min-w-0 flex-1 bg-transparent [&:fullscreen]:bg-black">
            {modelSelected ? <>
              <div className="absolute inset-0 lg:left-16"><SafeViewer /></div>
              <ViewerTools stage={stage} />
              <OrbitScrubbers />
            </> : (
              <div className="grid h-full place-items-center p-8 text-center">
                <div className="max-w-sm">
                  <p className="text-2xl font-medium">{step === "size" ? "Ihre Ringgröße zuerst" : "Wählen Sie Ihren Siegelring"}</p>
                  <p className="mt-3 text-sm text-muted">{step === "size"
                    ? "Wählen Sie Ihre Ringgröße. Im nächsten Schritt entscheiden Sie sich für Ihren Siegelring."
                    : "Nach Ihrer Auswahl können Sie Ihren Ring in 3D gestalten."}</p>
                </div>
              </div>
            )}
          </div>
          <StepMenu className="w-[240px] shrink-0 flex-col items-end self-center max-lg:hidden" />
        </div>

        <StepMenu className="scrollbar-none -mx-1 overflow-x-auto px-1 lg:hidden" />
        {!desktop && <Panels prices={prices} />}

        <BottomBar prices={prices} />
      </div>

      {desktop && (
        <aside>
          <div className="sticky top-4 flex max-h-[calc(100vh-2rem)] flex-col gap-3 overflow-y-auto rounded-[32px] bg-white/35 p-3">
            <Panels prices={prices} />
          </div>
        </aside>
      )}
      <Toast />
    </main>
  );
}

function Panels({ prices }: { prices: PriceTable }) {
  return <div className="flex flex-col gap-3"><ActivePanel prices={prices} /></div>;
}
