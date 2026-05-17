import React, { useMemo, useState, useEffect } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useLumarkStore } from "../../lib/store";
import type { WatermarkPosition } from "../../lib/types";
import { formatFileSize } from "../../lib/utils";
import { useT } from "../../lib/i18n";
import { ImageOff, ImageIcon } from "lucide-react";

function positionToStyle(
  position: WatermarkPosition,
  margin: number
): React.CSSProperties {
  const base: React.CSSProperties = { position: "absolute", margin };
  switch (position) {
    case "top-left":      return { ...base, top: 0, left: 0 };
    case "top-center":    return { ...base, top: 0, left: "50%", transform: "translateX(-50%)" };
    case "top-right":     return { ...base, top: 0, right: 0 };
    case "center-left":   return { ...base, top: "50%", left: 0, transform: "translateY(-50%)" };
    case "center":        return { ...base, top: "50%", left: "50%", transform: "translate(-50%, -50%)" };
    case "center-right":  return { ...base, top: "50%", right: 0, transform: "translateY(-50%)" };
    case "bottom-left":   return { ...base, bottom: 0, left: 0 };
    case "bottom-center": return { ...base, bottom: 0, left: "50%", transform: "translateX(-50%)" };
    case "bottom-right":  return { ...base, bottom: 0, right: 0 };
  }
}

export const PreviewCanvas: React.FC = () => {
  const selectedPath = useLumarkStore((s) => s.selectedImagePath);
  const images = useLumarkStore((s) => s.images);
  const config = useLumarkStore((s) => s.visibleConfig);
  const t = useT();
  const [loadError, setLoadError] = useState(false);

  const selectedImage = useMemo(
    () => images.find((img) => img.path === selectedPath),
    [images, selectedPath]
  );

  // Reset the error flag whenever the user switches images.
  useEffect(() => {
    setLoadError(false);
  }, [selectedImage?.previewPath, selectedImage?.path]);

  const watermarkStyle = useMemo((): React.CSSProperties => {
    const pos = positionToStyle(config.position, config.margin);
    return {
      ...pos,
      fontSize: `${config.fontSize}px`,
      color: config.color,
      opacity: config.opacity / 100,
      transform: `${pos.transform ?? ""} rotate(${config.rotation}deg)`.trim(),
      whiteSpace: "pre-line",
      textAlign: "center",
      fontWeight: 700,
      lineHeight: 1.2,
      maxWidth: `calc(100% - ${Math.max(config.margin * 2, 24)}px)`,
      overflowWrap: "break-word",
      pointerEvents: "none",
      userSelect: "none",
      textShadow: "0 1px 4px rgba(0,0,0,0.32)",
    };
  }, [config]);

  if (!selectedImage) {
    return (
      <div className="region-canvas flex flex-1 items-center justify-center">
        <div className="flex flex-col items-center gap-2 text-[hsl(var(--color-text-3))]">
          <ImageIcon size={26} strokeWidth={1.2} />
          <span className="text-[12px]">{t("preview.selectImage")}</span>
        </div>
      </div>
    );
  }

  // The webview can only load files inside the asset-protocol scope
  // ($APPCACHE/**). The Rust load_images command writes a JPG preview
  // into that cache and reports its absolute path back as previewPath.
  // If that path is missing for any reason, fall back to a graceful
  // error state (never a broken-image icon).
  const previewSrc = selectedImage.previewPath
    ? convertFileSrc(selectedImage.previewPath)
    : null;
  const showError = !previewSrc || loadError;

  return (
    <div className="region-canvas relative flex min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 items-center justify-center px-8 pt-8 pb-4">
        {showError ? (
          <div className="flex max-w-[420px] flex-col items-center gap-3 rounded-[var(--r-5)] border border-[hsl(var(--color-hairline))] bg-[hsl(var(--color-surface))] px-6 py-7 text-center shadow-[var(--depth-2)]">
            <div className="flex h-10 w-10 items-center justify-center rounded-[var(--r-4)] bg-[hsl(var(--color-surface-2))] text-[hsl(var(--color-text-3))]">
              <ImageOff size={18} strokeWidth={1.6} />
            </div>
            <div className="flex flex-col gap-1">
              <p className="t-h3">{t("preview.unavailableTitle")}</p>
              <p className="t-meta text-[12px] leading-[1.55]">
                {t("preview.unavailableBody")}
              </p>
            </div>
          </div>
        ) : (
          <div className="relative inline-block max-h-full max-w-full overflow-hidden rounded-[var(--r-4)] bg-[hsl(var(--color-surface))] shadow-[var(--depth-3)]">
            <div className="relative checkerboard">
              <img
                src={previewSrc}
                alt={selectedImage.name}
                className="block max-h-[calc(100vh-180px)] max-w-full object-contain"
                draggable={false}
                onError={() => setLoadError(true)}
              />
              {config.visibleMarkText && (
                <div style={watermarkStyle}>{config.visibleMarkText}</div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 px-6 pb-4 pt-1">
        <p className="t-meta min-w-0 truncate text-[11.5px] font-medium text-[hsl(var(--color-text-2))]">
          {selectedImage.name}
        </p>
        <p className="t-num shrink-0 text-[11px] text-[hsl(var(--color-text-3))]">
          {selectedImage.width} × {selectedImage.height} ·{" "}
          {formatFileSize(selectedImage.size)}
        </p>
      </div>
    </div>
  );
};
