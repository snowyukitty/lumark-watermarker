import React, { useEffect, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import {
  isEngineReady,
  renderWatermarkInWasm,
} from "../../lib/wasmEngine";
import { useLumarkStore } from "../../lib/store";
import { ImageOff } from "lucide-react";

const THUMB_RENDER_EDGE = 160;
const DEBOUNCE_MS = 350;

interface Props {
  thumbnailPath?: string;
  imagePath?: string;
  alt: string;
  size?: number;
}

interface ThumbBuffer {
  data: Uint8Array;
  width: number;
  height: number;
}

const bufferCache = new Map<string, ThumbBuffer>();

async function loadThumbBuffer(
  thumbnailPath: string
): Promise<ThumbBuffer> {
  const cached = bufferCache.get(thumbnailPath);
  if (cached) return cached;

  const url = convertFileSrc(thumbnailPath);
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const blob = await resp.blob();
  const bitmap = await createImageBitmap(blob);

  try {
    const sw = bitmap.width;
    const sh = bitmap.height;
    const shortEdge = Math.min(sw, sh);
    const scale =
      shortEdge > THUMB_RENDER_EDGE
        ? THUMB_RENDER_EDGE / shortEdge
        : 1;
    const tw = Math.max(1, Math.round(sw * scale));
    const th = Math.max(1, Math.round(sh * scale));

    const tmp = document.createElement("canvas");
    tmp.width = tw;
    tmp.height = th;
    const ctx = tmp.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("No 2D context");
    ctx.drawImage(bitmap, 0, 0, tw, th);
    const imageData = ctx.getImageData(0, 0, tw, th);
    const data = new Uint8Array(imageData.data.buffer.slice(0));
    const buf = { data, width: tw, height: th };
    bufferCache.set(thumbnailPath, buf);
    return buf;
  } finally {
    bitmap.close();
  }
}

export const WatermarkedThumb: React.FC<Props> = ({
  thumbnailPath,
  imagePath,
  alt,
  size,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const globalConfig = useLumarkStore((s) => s.visibleConfig);
  const imageOverrides = useLumarkStore((s) => s.imageOverrides);
  const imageWmConfig = useLumarkStore((s) => s.imageWatermarkConfig);

  const override = imagePath ? imageOverrides[imagePath] : undefined;
  const config = override ? { ...globalConfig, ...override } : globalConfig;
  const [failed, setFailed] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasWatermark =
    !!config.visibleMarkText.trim() ||
    imageWmConfig.enabled;

  useEffect(() => {
    if (!thumbnailPath || !isEngineReady() || !hasWatermark) {
      setFailed(false);
      return;
    }

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      (async () => {
        try {
          const buf = await loadThumbBuffer(thumbnailPath);
          const out = renderWatermarkInWasm(
            buf.data,
            buf.width,
            buf.height,
            JSON.stringify(config),
            JSON.stringify(imageWmConfig)
          );
          const canvas = canvasRef.current;
          if (!canvas) return;
          canvas.width = buf.width;
          canvas.height = buf.height;
          const ctx = canvas.getContext("2d");
          if (!ctx) return;
          const id = new ImageData(
            new Uint8ClampedArray(out.buffer, out.byteOffset, out.byteLength),
            buf.width,
            buf.height
          );
          ctx.putImageData(id, 0, 0);
          setFailed(false);
        } catch {
          setFailed(true);
        }
      })();
    }, DEBOUNCE_MS);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [thumbnailPath, config, imageWmConfig, hasWatermark]);

  if (!thumbnailPath || failed) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[hsl(var(--color-surface-3))] text-[hsl(var(--color-text-4))]">
        <ImageOff size={size ?? 14} strokeWidth={1.6} />
      </div>
    );
  }

  if (!hasWatermark || !isEngineReady()) {
    return (
      <img
        src={convertFileSrc(thumbnailPath)}
        alt={alt}
        className="block h-full w-full object-contain"
        loading="lazy"
        draggable={false}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      className="block h-full w-full object-contain"
      title={alt}
    />
  );
};
