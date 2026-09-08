import React, { useEffect, useMemo, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import {
  ensureEngineReady,
  renderWatermarkInWasm,
} from "../../lib/wasmEngine";
import { useLumarkStore } from "../../lib/store";
import { usePreviewAssets } from "../../lib/previewAssets";
import { BoundedCache } from "../../lib/boundedCache";
import { useT } from "../../lib/i18n";
import { ImageOff, Loader2 } from "lucide-react";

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

const bufferCache = new BoundedCache<ThumbBuffer>(8 * 1024 * 1024);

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
    bufferCache.set(thumbnailPath, buf, data.byteLength);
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
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const globalConfig = useLumarkStore((s) => s.visibleConfig);
  const imageOverrides = useLumarkStore((s) => s.imageOverrides);
  const imageWmConfig = useLumarkStore((s) => s.imageWatermarkConfig);

  const asset = usePreviewAssets();
  const logoPath = useLumarkStore((s) => s.logoPath);
  const override = imagePath ? imageOverrides[imagePath] : undefined;
  const config = useMemo(() => override ? { ...globalConfig, ...override } : globalConfig, [globalConfig, override]);
  const [painted, setPainted] = useState(false);
  const [failed, setFailed] = useState(false);
  const hasWatermark = !!config.visibleMarkText.trim() || imageWmConfig.enabled;

  useEffect(() => {
    let cancelled = false;
    setPainted(false);
    setFailed(false);
    if (!thumbnailPath || !hasWatermark) return;
    if (imageWmConfig.enabled && (asset.path !== logoPath || asset.status !== "ready")) return;
    const timer = setTimeout(async () => {
      try {
        await ensureEngineReady();
        const buf = await loadThumbBuffer(thumbnailPath);
        if (cancelled) return;
        const out = renderWatermarkInWasm(buf.data, buf.width, buf.height,
          JSON.stringify(config), JSON.stringify(imageWmConfig));
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = buf.width;
        canvas.height = buf.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("No canvas context");
        ctx.putImageData(new ImageData(new Uint8ClampedArray(out), buf.width, buf.height), 0, 0);
        setPainted(true);
      } catch {
        if (!cancelled) setFailed(true);
      }
    }, DEBOUNCE_MS);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [thumbnailPath, config, imageWmConfig, hasWatermark, asset.revision, asset.status, asset.path, logoPath]);

  const assetFailed = imageWmConfig.enabled && asset.status === "error";
  const pending = hasWatermark && !painted && !failed && !assetFailed;
  return (
    <div className="relative h-full w-full" aria-busy={pending}>
      <canvas ref={canvasRef} aria-label={alt}
        className={`block h-full w-full object-contain ${painted ? "" : "invisible"}`} />
      {!painted && (thumbnailPath && !failed && !assetFailed ? (
        <img src={convertFileSrc(thumbnailPath)} alt={alt}
          className="absolute inset-0 h-full w-full object-contain" loading="lazy"
          draggable={false} onError={() => setFailed(true)} />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-[hsl(var(--color-text-4))]">
          <ImageOff size={size ?? 14} />
        </div>
      ))}
      {pending && <Loader2 aria-label={t("preview.preparing")} size={10} className="absolute right-0.5 top-0.5 animate-spin" />}
    </div>
  );
};
