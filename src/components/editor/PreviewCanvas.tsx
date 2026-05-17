import React, { useMemo } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useLumarkStore } from "../../lib/store";
import type { WatermarkPosition } from "../../lib/types";
import { ImageIcon } from "lucide-react";

/**
 * Map 9-grid position to CSS placement on the preview canvas.
 */
function positionToStyle(
  position: WatermarkPosition,
  margin: number
): React.CSSProperties {
  const base: React.CSSProperties = { position: "absolute", margin };
  switch (position) {
    case "top-left":
      return { ...base, top: 0, left: 0 };
    case "top-center":
      return { ...base, top: 0, left: "50%", transform: "translateX(-50%)" };
    case "top-right":
      return { ...base, top: 0, right: 0 };
    case "center-left":
      return { ...base, top: "50%", left: 0, transform: "translateY(-50%)" };
    case "center":
      return {
        ...base,
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
      };
    case "center-right":
      return { ...base, top: "50%", right: 0, transform: "translateY(-50%)" };
    case "bottom-left":
      return { ...base, bottom: 0, left: 0 };
    case "bottom-center":
      return {
        ...base,
        bottom: 0,
        left: "50%",
        transform: "translateX(-50%)",
      };
    case "bottom-right":
      return { ...base, bottom: 0, right: 0 };
  }
}

export const PreviewCanvas: React.FC = () => {
  const selectedPath = useLumarkStore((s) => s.selectedImagePath);
  const images = useLumarkStore((s) => s.images);
  const config = useLumarkStore((s) => s.visibleConfig);

  const selectedImage = useMemo(
    () => images.find((img) => img.path === selectedPath),
    [images, selectedPath]
  );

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
      lineHeight: 1.3,
      pointerEvents: "none",
      userSelect: "none",
      textShadow: "0 1px 4px rgba(0,0,0,0.3)",
    };
  }, [config]);

  // Empty state
  if (!selectedImage) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[hsl(var(--color-bg-secondary))]">
        <div className="flex flex-col items-center gap-3 text-[hsl(var(--color-text-tertiary))]">
          <ImageIcon size={40} strokeWidth={1} />
          <span className="text-sm">Select an image to preview</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex items-center justify-center bg-[hsl(var(--color-bg-secondary))] overflow-hidden p-6">
      <div className="relative inline-block max-w-full max-h-full checkerboard rounded-[var(--radius-lg)] overflow-hidden shadow-[var(--shadow-lg)]">
        {/* Image */}
        <img
          src={convertFileSrc(selectedImage.path)}
          alt={selectedImage.name}
          className="block max-w-full max-h-[calc(100vh-180px)] object-contain"
          draggable={false}
        />

        {/* CSS Watermark Overlay (preview-only, not export truth) */}
        {config.visibleMarkText && (
          <div style={watermarkStyle}>{config.visibleMarkText}</div>
        )}
      </div>
    </div>
  );
};
