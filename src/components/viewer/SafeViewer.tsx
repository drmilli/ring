"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, type ReactNode } from "react";
import { coatingById } from "@/data/catalog";
import { useConfigurator } from "@/lib/configurator/store";
import { ShapeIcon } from "@/components/configurator/controls";

// The 3D viewer needs WebGL and is loaded in the browser only.
const RingViewer = dynamic(() => import("./RingViewer"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-muted">3D-Ansicht wird geladen…</div>,
});

/** True when the browser can create a WebGL context at all. */
function webglAvailable() {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    (gl as WebGLRenderingContext | null)?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

/** Shown instead of the 3D ring when WebGL is unavailable or the GPU context is lost. */
function Fallback({ onRetry, lost }: { onRetry: () => void; lost: boolean }) {
  const modelId = useConfigurator(s => s.config.modelId);
  const coating = coatingById(useConfigurator(s => s.config.coatingId));
  return (
    <div className="grid h-full place-items-center p-6">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <span className="grid size-28 place-items-center rounded-full shadow-inner"
          style={{ background: `radial-gradient(circle at 30% 25%, #fff9 0%, transparent 50%), ${coating.color}` }}>
          <ShapeIcon id={modelId} className="size-14 text-ink/70" />
        </span>
        <p className="text-[15px] font-medium">
          {lost ? "Die 3D-Vorschau wurde angehalten." : "Die 3D-Vorschau kann in diesem Browser nicht starten."}
        </p>
        <p className="text-sm text-muted">
          {lost
            ? "Die Grafikkarte wurde zurückgesetzt. Sie können weiter konfigurieren; Ihre Auswahl bleibt erhalten."
            : "3D-Grafik (WebGL) ist ausgeschaltet. Öffnen Sie diese Seite in Chrome, Safari oder Firefox mit aktivierter Hardwarebeschleunigung. Sie können Ihren Ring trotzdem konfigurieren und bestellen."}
        </p>
        <button type="button" onClick={onRetry} className="rounded-full border border-line px-5 py-2.5 text-sm hover:border-neutral-400">
          Erneut versuchen
        </button>
      </div>
    </div>
  );
}

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error("3D viewer failed:", error); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/**
 * The 3D viewer with a graceful fallback: if WebGL is unavailable, the renderer
 * throws, or the GPU context is lost, the rest of the configurator keeps working.
 */
export function SafeViewer() {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"unknown" | "ok" | "unavailable" | "lost">("unknown");
  const retry = () => { setStatus("unknown"); setAttempt(a => a + 1); };

  useEffect(() => {
    if (status === "unknown") setStatus(webglAvailable() ? "ok" : "unavailable");
  }, [status]);
  if (status === "unavailable" || status === "lost") return <Fallback onRetry={retry} lost={status === "lost"} />;
  if (status !== "ok") return null;

  return (
    <Boundary key={attempt} fallback={<Fallback onRetry={retry} lost={false} />}>
      <RingViewer onContextLost={() => setStatus("lost")} />
    </Boundary>
  );
}
