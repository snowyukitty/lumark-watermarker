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
      <div className="section-card p-4">
        <div className="mb-3">
          <p className="panel-heading">Text</p>
          <p className="meta-text mt-1">
            Visible copy stays separate from hidden watermark text.
          </p>
        </div>
        <Textarea
          label="Watermark Text"
          placeholder="Enter watermark text..."
          value={config.visibleMarkText}
          onChange={(e) => setConfig({ visibleMarkText: e.target.value })}
          description="Rendered as the visible CSS preview overlay in Milestone A."
        />
      </div>

      <div className="section-card flex flex-col gap-4 p-4">
        <div>
          <p className="panel-heading">Style</p>
          <p className="meta-text mt-1">Preview styling for the visible overlay.</p>
        </div>

        <Slider
          label="Font Size"
          value={config.fontSize}
          min={12}
          max={120}
          unit="px"
          onChange={(v) => setConfig({ fontSize: v })}
        />

        <div className="flex flex-col gap-1.5">
          <label className="field-label">
            Color
          </label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={config.color}
              onChange={(e) => setConfig({ color: e.target.value })}
              className="h-10 w-11 shrink-0 cursor-pointer rounded-[var(--radius-md)] border border-[hsl(var(--color-border-subtle))] bg-transparent p-1 shadow-[var(--shadow-xs)]"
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
        <p className="meta-text -mt-2">
          Preview-only in v0.1. Export rotation coming in a future update.
        </p>
      </div>

      <div className="section-card flex flex-col gap-4 p-4">
        <div>
          <p className="panel-heading">Placement</p>
          <p className="meta-text mt-1">Nine-grid position and image-edge spacing.</p>
        </div>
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

      <div className="section-card p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="panel-heading">Advanced</p>
          <Badge>Coming Soon</Badge>
        </div>
        <div className="chip-row">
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
