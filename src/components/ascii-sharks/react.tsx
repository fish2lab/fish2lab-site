"use client";

import { useEffect, useRef } from "react";
import { OceanEngine } from "./engine";
import type { OceanTheme } from "./renderer";
import type { SharkSpec } from "./world";

/** Glyphs come from the canvas's font-family, so give it (or a parent) a monospace font. */
export function AsciiOcean({
  className,
  sharks,
  theme,
  paused = false,
  visibilitySelector,
}: {
  className?: string;
  sharks?: SharkSpec[];
  theme?: OceanTheme;
  paused?: boolean;
  visibilitySelector?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<OceanEngine | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new OceanEngine(canvas, sharks, theme, { paused, visibilityTargets: visibilitySelector });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // The roster and theme are fixed for the life of the canvas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setPaused(Boolean(paused));
  }, [paused]);

  return <canvas ref={canvasRef} aria-hidden="true" className={`ascii-ocean ${className ?? ""}`} />;
}
