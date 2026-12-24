import React, { useEffect, useMemo, useRef } from "react";
import { useT } from "../../lib/i18n";
import { legibleSample, paintMarks } from "../../lib/pixels";
import { SCENE_IDS, paintScene } from "../../lib/sampleScenes";
import type { VisibleWatermarkConfig } from "../../lib/types";
import { useEngineReady } from "../../lib/wasmEngine";

/** Marks are drawn larger than on a real picture, to stay legible. */
const SAMPLE_SCALE = 2.8;

/** The user's mark on three very different pictures, drawn by the same
 *  engine that exports. */
export const SampleScenes: React.FC<{ config: VisibleWatermarkConfig }> = ({ config }) => {
  const t = useT();
  const engineReady = useEngineReady();
  const listRef = useRef<HTMLUListElement | null>(null);
  const scenes = useMemo(() => SCENE_IDS.map(paintScene), []);
  const text = config.visibleMarkText.trim() ? config.visibleMarkText : t("looks.sampleText");

  useEffect(() => {
    if (!engineReady) return;
    const frame = requestAnimationFrame(() => {
      const canvases = listRef.current?.querySelectorAll("canvas") ?? [];
      const shown = { ...config, visibleMarkText: text };
      scenes.forEach((pixels, i) =>
        paintMarks(canvases[i], pixels, legibleSample(shown, pixels, SAMPLE_SCALE), null)
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [engineReady, scenes, config, text]);

  return (
    <ul ref={listRef} className="grid w-full grid-cols-3 gap-3" aria-label={t("empty.samples")}>
      {SCENE_IDS.map((id) => (
        <li
          key={id}
          className="overflow-hidden rounded-[var(--r-4)] border border-[hsl(var(--color-hairline))] bg-[hsl(var(--color-surface-2))] shadow-[var(--depth-2)]"
        >
          <canvas
            role="img"
            aria-label={t(`empty.sample.${id}`)}
            className="block aspect-[3/2] w-full"
          />
        </li>
      ))}
    </ul>
  );
};
