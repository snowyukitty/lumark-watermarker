import React, { useMemo } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useLumarkStore } from "../../lib/store";
import type { WatermarkPosition } from "../../lib/types";
import { Badge } from "../ui/Badge";
import { ImageIcon, Maximize2 } from "lucide-react";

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
      maxWidth: `calc(100% - ${Math.max(config.margin * 2, 24)}px)`,
      overflowWrap: "break-word",
      pointerEvents: "none",
      userSelect: "none",
      textShadow: "0 1px 4px rgba(0,0,0,0.3)",
    };
  }, [config]);

  // Empty state
  if (!selectedImage) {
    return (
      <div className="flex flex-1 items-center justify-center bg-[hsl(var(--color-bg-secondary)/0.52)]">
        <div className="flex flex-col items-center gap-3 text-[hsl(var(--color-text-tertiary))]">
          <ImageIcon size={40} strokeWidth={1} />
          <span className="text-sm">Select an image to preview</span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden bg-[hsl(var(--color-bg-secondary)/0.42)] p-4 min-[1440px]:p-6">
      <div className="absolute left-4 top-4 flex max-w-[56%] min-w-0 items-center gap-2 min-[1440px]:left-5 min-[1440px]:top-5">
        <Badge variant="brand">Lumark Preview</Badge>
        <span className="hidden rounded-full border border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-surface-elevated)/0.72)] px-3 py-1 text-[11px] font-semibold text-[hsl(var(--color-text-tertiary))] shadow-[var(--shadow-xs)] min-[1440px]:inline-flex">
          CSS overlay
        </span>
        <span className="hidden rounded-full border border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-surface-elevated)/0.72)] px-3 py-1 text-[11px] font-semibold text-[hsl(var(--color-text-tertiary))] shadow-[var(--shadow-xs)] min-[1360px]:inline-flex">
          Local file
        </span>
      </div>

      <div className="absolute right-4 top-4 flex items-center gap-1 rounded-full border border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-surface-elevated)/0.72)] p-1 shadow-[var(--shadow-xs)] min-[1440px]:right-5 min-[1440px]:top-5">
        {["Fit", "100%"].map((label) => (
          <span
            key={label}
            className="rounded-full px-2 py-1 text-[11px] font-semibold text-[hsl(var(--color-text-tertiary))] min-[1440px]:px-2.5"
          >
            {label}
          </span>
        ))}
        <span className="flex h-6 w-6 items-center justify-center rounded-full text-[hsl(var(--color-text-tertiary))]">
          <Maximize2 size={12} />
        </span>
      </div>

      <div className="section-card max-h-full max-w-full p-2.5 shadow-[var(--shadow-lg)] min-[1440px]:p-3">
        <div className="relative inline-block max-h-full max-w-full overflow-hidden rounded-[var(--radius-md)] border border-[hsl(var(--color-border-subtle))] checkerboard">
          {/* Image */}
          <img
            src={convertFileSrc(selectedImage.path)}
            alt={selectedImage.name}
            className="block max-h-[calc(100vh-220px)] max-w-full object-contain"
            draggable={false}
          />

          {/* CSS Watermark Overlay (preview-only, not export truth) */}
          {config.visibleMarkText && (
            <div style={watermarkStyle}>{config.visibleMarkText}</div>
          )}
        </div>
        <div className="flex items-center justify-between px-1 pt-3">
          <p className="max-w-[360px] truncate text-xs font-semibold text-[hsl(var(--color-text-secondary))]">
            {selectedImage.name}
          </p>
          <p className="text-[11px] text-[hsl(var(--color-text-tertiary))]">
            {selectedImage.width} x {selectedImage.height}
          </p>
        </div>
      </div>
    </div>
  );
};
