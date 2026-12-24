import React, { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import { useT } from "../../lib/i18n";
import { LOOKS, matchingLook } from "../../lib/looks";
import type { MarkStyle } from "../../lib/looks";
import { legibleSample, paintMarks } from "../../lib/pixels";
import type { Pixels } from "../../lib/pixels";
import { rovingIndex } from "../../lib/roving";
import { useEngineReady } from "../../lib/wasmEngine";
import type { ImageItem, VisibleWatermarkConfig } from "../../lib/types";
import { loadThumbPixels } from "../editor/WatermarkedThumb";

/** Marks are drawn larger than life here. At true size they would be a
 *  few pixels tall and all looks would seem the same. */
const SAMPLE_SCALE = 3.6;
const DEBOUNCE_MS = 120;
const COLUMNS = 3;

interface Props {
  image: ImageItem | undefined;
  config: VisibleWatermarkConfig;
  onChoose: (style: MarkStyle) => void;
}

/** Ready-made styles, each drawn on the user's own picture. */
export const LookPicker: React.FC<Props> = ({ image, config, onChoose }) => {
  const t = useT();
  const engineReady = useEngineReady();
  const groupRef = useRef<HTMLDivElement | null>(null);
  const [pixels, setPixels] = useState<Pixels | null>(null);
  const active = LOOKS.findIndex((look) => look.id === matchingLook(config));
  const text = config.visibleMarkText.trim() ? config.visibleMarkText : t("looks.sampleText");

  const thumbnailPath = image?.thumbnailPath;
  useEffect(() => {
    if (!thumbnailPath) return;
    let cancelled = false;
    loadThumbPixels(thumbnailPath).then(
      (loaded) => !cancelled && setPixels(loaded),
      () => !cancelled && setPixels(null)
    );
    return () => {
      cancelled = true;
    };
  }, [thumbnailPath]);

  const toneMap = image?.toneMap;
  useEffect(() => {
    if (!engineReady || !pixels) return;
    const timer = setTimeout(() => {
      const canvases = groupRef.current?.querySelectorAll("canvas") ?? [];
      LOOKS.forEach((look, i) => {
        const sample = legibleSample({ ...look.style, visibleMarkText: text }, pixels, SAMPLE_SCALE);
        paintMarks(canvases[i], pixels, sample, null, toneMap);
      });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [engineReady, pixels, text, toneMap]);

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    const next = rovingIndex(e.key, index, LOOKS.length, COLUMNS);
    if (next === null) return;
    e.preventDefault();
    onChoose(LOOKS[next].style);
    groupRef.current?.querySelectorAll("button")[next].focus();
  };

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={t("looks.title")}
      className="grid gap-2"
      style={{ gridTemplateColumns: `repeat(${COLUMNS}, minmax(0, 1fr))` }}
    >
      {LOOKS.map((look, i) => {
        const checked = i === active;
        return (
          <button
            key={look.id}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={i === Math.max(active, 0) ? 0 : -1}
            onClick={() => onChoose(look.style)}
            onKeyDown={(e) => handleKeyDown(e, i)}
            className={cn(
              "group flex min-w-0 flex-col gap-1.5 rounded-[var(--r-3)] p-1 text-left transition-colors",
              "focus-visible:outline-none focus-visible:[box-shadow:var(--ring-focus)]",
              checked
                ? "bg-[hsl(var(--color-ink)/0.1)]"
                : "hover:bg-[hsl(var(--color-surface-hover))]"
            )}
          >
            <span
              className={cn(
                "block h-[54px] w-full overflow-hidden rounded-[var(--r-2)] bg-[hsl(var(--color-surface-3))]",
                checked && "outline outline-2 outline-[hsl(var(--color-ink))]"
              )}
            >
              <canvas className="block h-full w-full object-contain" aria-hidden />
            </span>
            <span
              className={cn(
                "truncate px-0.5 text-[11px] font-medium",
                checked
                  ? "text-[hsl(var(--color-text))]"
                  : "text-[hsl(var(--color-text-2))]"
              )}
            >
              {t(`looks.${look.id}`)}
            </span>
          </button>
        );
      })}
    </div>
  );
};
