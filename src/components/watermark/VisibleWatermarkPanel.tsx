import React from "react";
import { useLumarkStore } from "../../lib/store";
import { Textarea } from "../ui/Textarea";
import { Slider } from "../ui/Slider";
import { PositionGrid } from "./PositionGrid";
import { useT } from "../../lib/i18n";
import type { WatermarkPosition } from "../../lib/types";

export const VisibleWatermarkPanel: React.FC = () => {
  const config = useLumarkStore((s) => s.visibleConfig);
  const setConfig = useLumarkStore((s) => s.setVisibleConfig);
  const t = useT();

  return (
    <div className="flex min-w-0 flex-col">
      <section className="insp-section">
        <h3 className="insp-section-label">{t("inspector.text")}</h3>
        <Textarea
          placeholder={t("inspector.textPlaceholder")}
          value={config.visibleMarkText}
          onChange={(e) => setConfig({ visibleMarkText: e.target.value })}
        />
        <p className="t-meta mt-2 text-[11.5px]">{t("inspector.textHint")}</p>
      </section>

      <section className="insp-section">
        <h3 className="insp-section-label">{t("inspector.style")}</h3>
        <div className="flex flex-col gap-5">
          <Slider
            label={t("inspector.fontSize")}
            value={config.fontSize}
            min={12}
            max={120}
            unit="px"
            onChange={(v) => setConfig({ fontSize: v })}
          />

          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <span className="t-label">{t("inspector.color")}</span>
              <span className="t-num text-[11.5px] font-mono text-[hsl(var(--color-text-3))]">
                {config.color.toUpperCase()}
              </span>
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <label className="field-surface relative flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[var(--r-3)]">
                <span
                  className="block h-4 w-4 rounded-[5px]"
                  style={{ background: config.color, boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.08)" }}
                />
                <input
                  type="color"
                  value={config.color}
                  onChange={(e) => setConfig({ color: e.target.value })}
                  className="absolute inset-0 cursor-pointer opacity-0"
                  aria-label={t("inspector.color")}
                />
              </label>
              <input
                type="text"
                value={config.color}
                onChange={(e) => setConfig({ color: e.target.value })}
                className="field-surface h-9 min-w-0 flex-1 rounded-[var(--r-3)] px-3 text-[12.5px] font-mono text-[hsl(var(--color-text))] focus:outline-none"
              />
            </div>
          </div>

          <Slider
            label={t("inspector.opacity")}
            value={config.opacity}
            min={0}
            max={100}
            unit="%"
            onChange={(v) => setConfig({ opacity: v })}
          />

          <Slider
            label={t("inspector.rotation")}
            value={config.rotation}
            min={-180}
            max={180}
            unit="°"
            onChange={(v) => setConfig({ rotation: v })}
          />
        </div>
      </section>

      <section className="insp-section">
        <h3 className="insp-section-label">{t("inspector.placement")}</h3>
        <div className="flex items-start gap-5">
          <PositionGrid
            value={config.position}
            onChange={(pos: WatermarkPosition) => setConfig({ position: pos })}
          />
          <div className="min-w-0 flex-1 pt-1">
            <Slider
              label={t("inspector.margin")}
              value={config.margin}
              min={0}
              max={100}
              unit="px"
              onChange={(v) => setConfig({ margin: v })}
            />
          </div>
        </div>
      </section>
    </div>
  );
};
