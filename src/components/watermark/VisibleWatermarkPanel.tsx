import React from "react";
import { useLumarkStore } from "../../lib/store";
import { Textarea } from "../ui/Textarea";
import { Slider } from "../ui/Slider";
import { PositionGrid } from "./PositionGrid";
import { Badge } from "../ui/Badge";
import type { WatermarkPosition } from "../../lib/types";

export const VisibleWatermarkPanel: React.FC = () => {
  const config = useLumarkStore((s) => s.visibleConfig);
  const setConfig = useLumarkStore((s) => s.setVisibleConfig);

  return (
    <div className="flex flex-col gap-4 p-4">
      {/* Section header */}
      <div className="flex items-center gap-2">
        <h3 className="section-label">
          Visible Watermark
        </h3>
      </div>

      <div className="panel-card p-3">
        <Textarea
          label="Watermark Text"
          placeholder="Enter watermark text..."
          value={config.visibleMarkText}
          onChange={(e) => setConfig({ visibleMarkText: e.target.value })}
          description="Rendered as the visible CSS preview overlay in Milestone A."
        />
      </div>

      <div className="panel-card flex flex-col gap-4 p-3">
        <Slider
          label="Font Size"
          value={config.fontSize}
          min={12}
          max={120}
          unit="px"
          onChange={(v) => setConfig({ fontSize: v })}
        />

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-[hsl(var(--color-text-secondary))]">
            Color
          </label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={config.color}
              onChange={(e) => setConfig({ color: e.target.value })}
              className="h-9 w-10 cursor-pointer rounded-[var(--radius-md)] border border-[hsl(var(--color-border-subtle))] bg-transparent p-1 shadow-[var(--shadow-xs)]"
            />
            <input
              type="text"
              value={config.color}
              onChange={(e) => setConfig({ color: e.target.value })}
              className="field-base h-9 flex-1 rounded-[var(--radius-md)] px-3 text-xs font-mono text-[hsl(var(--color-text))] transition-all focus:border-[hsl(var(--color-border-focus))] focus:outline-none focus:ring-4 focus:ring-[hsl(var(--color-brand)/0.12)]"
            />
          </div>
        </div>

        <Slider
          label="Opacity"
          value={config.opacity}
          min={0}
          max={100}
          unit="%"
          onChange={(v) => setConfig({ opacity: v })}
        />

        <Slider
          label="Rotation"
          value={config.rotation}
          min={-180}
          max={180}
          unit="°"
          onChange={(v) => setConfig({ rotation: v })}
        />
        <p className="caption -mt-2">
          Preview-only in v0.1. Export rotation coming in a future update.
        </p>
      </div>

      {/* Position */}
      <div className="panel-card flex flex-col gap-4 p-3">
        <PositionGrid
          value={config.position}
          onChange={(pos: WatermarkPosition) => setConfig({ position: pos })}
        />

        <Slider
          label="Margin"
          value={config.margin}
          min={0}
          max={100}
          unit="px"
          onChange={(v) => setConfig({ margin: v })}
        />
      </div>

      {/* Future stubs */}
      <div className="panel-card p-3">
        <p className="section-label mb-2">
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
