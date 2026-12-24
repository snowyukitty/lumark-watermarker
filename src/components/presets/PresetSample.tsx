import React, { useEffect, useMemo, useRef } from "react";
import { useT } from "../../lib/i18n";
import { legibleSample, paintMarks } from "../../lib/pixels";
import type { Pixels } from "../../lib/pixels";
import { presetStyle } from "../../lib/presets";
import { paintScene } from "../../lib/sampleScenes";
import { replaceTokens } from "../../lib/tokens";
import type { TokenValues, WatermarkPreset } from "../../lib/types";
import { useEngineReady } from "../../lib/wasmEngine";

/** Marks are drawn larger than on a real picture, to stay legible. */
const SAMPLE_SCALE = 3.6;

let scene: Pixels | null = null;

/** What a preset looks like, drawn by the engine that exports. */
export const PresetSample: React.FC<{ preset: WatermarkPreset; tokenValues: TokenValues }> = ({
  preset,
  tokenValues,
}) => {
  const t = useT();
  const engineReady = useEngineReady();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const config = useMemo(
    () => ({
      ...presetStyle(preset),
      visibleMarkText: replaceTokens(preset.visibleTemplate, tokenValues),
    }),
    [preset, tokenValues]
  );

  useEffect(() => {
    if (!engineReady) return;
    const frame = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      scene ??= paintScene("bright");
      paintMarks(canvas, scene, legibleSample(config, scene, SAMPLE_SCALE), null);
    });
    return () => cancelAnimationFrame(frame);
  }, [engineReady, config]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={`${t("presets.previewAlt")}: ${preset.name}`}
      className="block h-[72px] w-[108px] shrink-0 rounded-[var(--r-1)] border border-[hsl(var(--color-hairline-soft))] bg-[hsl(var(--color-surface-2))]"
    />
  );
};
