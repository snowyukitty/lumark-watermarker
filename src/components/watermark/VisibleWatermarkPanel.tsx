import React from "react";
import { useLumarkStore } from "../../lib/store";
import { Input } from "../ui/Input";
import { Slider } from "../ui/Slider";
import { PositionGrid } from "./PositionGrid";
import { Badge } from "../ui/Badge";
import type { WatermarkPosition } from "../../lib/types";

export const VisibleWatermarkPanel: React.FC = () => {
  const config = useLumarkStore((s) => s.visibleConfig);
  const setConfig = useLumarkStore((s) => s.setVisibleConfig);

  return (
    <div className="flex flex-col gap-5 p-4">
      {/* Section header */}
      <div className="flex items-center gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--color-text-secondary))]">
          Visible Watermark
        </h3>
      </div>

      {/* Text */}
      <Input
        label="Watermark Text"
        placeholder="Enter watermark text..."
        value={config.visibleMarkText}
        onChange={(e) => setConfig({ visibleMarkText: e.target.value })}
      />

      {/* Font Size */}
      <Slider
        label="Font Size"
        value={config.fontSize}
        min={12}
        max={120}
        unit="px"
        onChange={(v) => setConfig({ fontSize: v })}
      />

      {/* Color */}
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-[hsl(var(--color-text-secondary))]">
          Color
        </label>
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={config.color}
            onChange={(e) => setConfig({ color: e.target.value })}
            className="w-8 h-8 rounded-[var(--radius-sm)] border border-[hsl(var(--color-border))] cursor-pointer bg-transparent"
          />
          <input
            type="text"
            value={config.color}
            onChange={(e) => setConfig({ color: e.target.value })}
            className="flex-1 h-8 rounded-[var(--radius-md)] border border-[hsl(var(--color-border))] bg-[hsl(var(--color-surface))] px-2 text-xs font-mono text-[hsl(var(--color-text))]"
          />
        </div>
      </div>

      {/* Opacity */}
      <Slider
        label="Opacity"
        value={config.opacity}
        min={0}
        max={100}
        unit="%"
        onChange={(v) => setConfig({ opacity: v })}
      />

      {/* Rotation — preview-only in v0.1, clearly labeled */}
      <div>
        <Slider
          label="Rotation"
          value={config.rotation}
          min={-180}
          max={180}
          unit="°"
          onChange={(v) => setConfig({ rotation: v })}
        />
        <p className="mt-1 text-[10px] text-[hsl(var(--color-text-tertiary))]">
          Preview-only in v0.1. Export rotation coming in a future update.
        </p>
      </div>

      {/* Position */}
      <PositionGrid
        value={config.position}
        onChange={(pos: WatermarkPosition) => setConfig({ position: pos })}
      />

      {/* Margin */}
      <Slider
        label="Margin"
        value={config.margin}
        min={0}
        max={100}
        unit="px"
        onChange={(v) => setConfig({ margin: v })}
      />

      {/* Future stubs */}
      <div className="border-t border-[hsl(var(--color-border))] pt-4 mt-1">
        <p className="text-[10px] uppercase tracking-wider font-semibold text-[hsl(var(--color-text-tertiary))] mb-2">
          Coming Soon
        </p>
        <div className="flex flex-wrap gap-1.5">
          <Badge>Font Weight</Badge>
          <Badge>Text Shadow</Badge>
          <Badge>Stroke</Badge>
          <Badge>Background Capsule</Badge>
          <Badge>Tiling Mode</Badge>
          <Badge>Image / Logo</Badge>
        </div>
      </div>
    </div>
  );
};
