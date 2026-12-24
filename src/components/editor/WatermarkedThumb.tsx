import React, { useEffect, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useEngineReady } from "../../lib/wasmEngine";
import { loadPixels, paintMarks } from "../../lib/pixels";
import type { Pixels } from "../../lib/pixels";
import { useLumarkStore } from "../../lib/store";
import type { ImageItem } from "../../lib/types";
import { ImageOff } from "lucide-react";

const THUMB_RENDER_EDGE = 160;
const DEBOUNCE_MS = 350;

const cache = new Map<string, Promise<Pixels>>();

/** Small pixels of an image, read once per thumbnail file. */
export function loadThumbPixels(thumbnailPath: string): Promise<Pixels> {
  let pixels = cache.get(thumbnailPath);
  if (!pixels) {
    pixels = loadPixels(convertFileSrc(thumbnailPath), THUMB_RENDER_EDGE);
    cache.set(thumbnailPath, pixels);
    pixels.catch(() => cache.delete(thumbnailPath));
  }
  return pixels;
}

interface Props {
  image: ImageItem;
  iconSize?: number;
}

/** Decorative: the button around it carries the file name. */
export const WatermarkedThumb: React.FC<Props> = ({ image, iconSize = 14 }) => {
  const { thumbnailPath, toneMap } = image;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const globalConfig = useLumarkStore((s) => s.visibleConfig);
  const override = useLumarkStore((s) => s.imageOverrides[image.path]);
  const imageWmConfig = useLumarkStore((s) => s.imageWatermarkConfig);
  const logoRevision = useLumarkStore((s) => s.logoRevision);
  const engineReady = useEngineReady();
  const [failed, setFailed] = useState(false);
  const [painted, setPainted] = useState(false);

  useEffect(() => {
    if (!thumbnailPath || !engineReady) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const pixels = await loadThumbPixels(thumbnailPath);
        if (cancelled || !canvasRef.current) return;
        const config = { ...globalConfig, ...override };
        paintMarks(canvasRef.current, pixels, config, imageWmConfig, toneMap);
        setPainted(true);
        setFailed(false);
      } catch {
        if (!cancelled) setFailed(true);
      }
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [thumbnailPath, toneMap, globalConfig, override, imageWmConfig, logoRevision, engineReady]);

  // The canvas stays, so that the next change can paint it again.
  return (
    <>
      {(!thumbnailPath || failed) && (
        <div className="flex h-full w-full items-center justify-center bg-[hsl(var(--color-surface-3))] text-[hsl(var(--color-text-4))]">
          <ImageOff size={iconSize} strokeWidth={1.6} />
        </div>
      )}
      {thumbnailPath && !painted && !failed && (
        <img
          src={convertFileSrc(thumbnailPath)}
          alt=""
          className="absolute inset-0 block h-full w-full object-contain"
          loading="lazy"
          draggable={false}
          onError={() => setFailed(true)}
        />
      )}
      <canvas
        ref={canvasRef}
        hidden={failed}
        className="block h-full w-full object-contain"
        aria-hidden
      />
    </>
  );
};
