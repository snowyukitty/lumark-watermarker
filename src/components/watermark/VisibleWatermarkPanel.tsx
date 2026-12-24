import React, { useCallback } from "react";
import { useLumarkStore } from "../../lib/store";
import { Switch } from "../ui/Switch";
import { Textarea } from "../ui/Textarea";
import { Slider } from "../ui/Slider";
import { PositionGrid } from "./PositionGrid";
import { LookPicker } from "./LookPicker";
import { useT } from "../../lib/i18n";
import { tokensIn } from "../../lib/tokens";
import { undrawableCharacters, useEngineReady } from "../../lib/wasmEngine";
import type { WatermarkPosition } from "../../lib/types";
import { isCustomPosition } from "../../lib/types";
import { cn } from "../../lib/utils";
import { Pipette, Crosshair } from "lucide-react";

/**
 * Curated swatch palette for the visible-mark colour.
 *
 * Top row: 6 watermark neutrals. Pure black + charcoal + slate +
 * stone-gray + soft-gray + pure white covers ~80 % of real-world
 * watermark use (legal, portfolio, social-handle, sample stamps).
 *
 * Bottom row: 10 muted Tailwind 500-weight accents. These are the
 * same hues the rest of the UI builds on so a coloured watermark
 * never clashes with the surrounding chrome.
 */
const PALETTE: { value: string; key: string }[] = [
  { value: "#000000", key: "black" },
  { value: "#1F1F1F", key: "charcoal" },
  { value: "#475569", key: "slate" },
  { value: "#9CA3AF", key: "stone" },
  { value: "#E5E7EB", key: "softGray" },
  { value: "#FFFFFF", key: "white" },
  { value: "#EF4444", key: "red" },
  { value: "#F97316", key: "orange" },
  { value: "#F59E0B", key: "amber" },
  { value: "#22C55E", key: "green" },
  { value: "#14B8A6", key: "teal" },
  { value: "#3B82F6", key: "blue" },
  { value: "#6366F1", key: "indigo" },
  { value: "#8B5CF6", key: "violet" },
  { value: "#EC4899", key: "pink" },
  { value: "#F43F5E", key: "rose" },
];

function normalizeHex(input: string): string {
  // Lowercase + handle "white"-vs-"#ffffff" case-insensitive
  // matching for the swatch ring without losing the user's
  // original casing in the input field.
  return input.trim().toLowerCase();
}

const HAS_EYEDROPPER = typeof window !== "undefined" && "EyeDropper" in window;

interface ColorFieldProps {
  label: string;
  value: string;
  onChange: (next: string) => void;
  onCanvasPick?: () => void;
  canvasPickActive?: boolean;
}

const ColorField: React.FC<ColorFieldProps> = ({ label, value, onChange, onCanvasPick, canvasPickActive }) => {
  const t = useT();
  const handleEyedropper = useCallback(async () => {
    if (!HAS_EYEDROPPER) return;
    try {
      // @ts-expect-error EyeDropper API is not yet in all TS libs
      const dropper = new window.EyeDropper();
      const result = await dropper.open();
      if (result?.sRGBHex) onChange(result.sRGBHex);
    } catch {
      // User cancelled or API unavailable
    }
  }, [onChange]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <span className="t-label">{label}</span>
        <span className="t-num text-[11.5px] font-mono text-[hsl(var(--color-text-3))]">
          {value.toUpperCase()}
        </span>
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <label className="field-surface relative flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[var(--r-3)]">
          <span
            className="block h-4 w-4 rounded-[5px]"
            style={{
              background: value,
              boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.08)",
            }}
          />
          <input
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
            aria-label={label}
          />
        </label>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label}
          className="field-surface h-9 min-w-0 flex-1 rounded-[var(--r-3)] px-3 text-[12.5px] font-mono text-[hsl(var(--color-text))] focus:outline-none"
        />
        {HAS_EYEDROPPER && (
          <button
            type="button"
            onClick={handleEyedropper}
            title={t("inspector.pickScreen")}
            aria-label={t("inspector.pickScreen")}
            className="field-surface flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--r-3)] text-[hsl(var(--color-text-3))] transition-colors hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text))]"
          >
            <Pipette size={13} strokeWidth={1.8} />
          </button>
        )}
        {onCanvasPick && (
          <button
            type="button"
            onClick={onCanvasPick}
            title={t("inspector.pickCanvas")}
            aria-label={t("inspector.pickCanvas")}
            aria-pressed={canvasPickActive}
            className={cn(
              "field-surface flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--r-3)] transition-colors",
              canvasPickActive
                ? "bg-[hsl(var(--color-ink)/0.12)] text-[hsl(var(--color-ink))]"
                : "text-[hsl(var(--color-text-3))] hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text))]"
            )}
          >
            <Crosshair size={13} strokeWidth={1.8} />
          </button>
        )}
      </div>
    </div>
  );
};

interface PaletteProps {
  active: string;
  onPick: (hex: string) => void;
  label: string;
}

const Palette: React.FC<PaletteProps> = ({ active, onPick, label }) => {
  const t = useT();
  const norm = normalizeHex(active);
  return (
    <div className="flex flex-col gap-1.5">
      <span className="t-meta text-[11px] text-[hsl(var(--color-text-3))]">
        {label}
      </span>
      <div className="grid grid-cols-8 gap-1.5">
        {PALETTE.map((p) => {
          const selected = normalizeHex(p.value) === norm;
          // White and soft-gray need a faint hairline so they're
          // visible against the surface they sit on.
          const needsHairline =
            normalizeHex(p.value) === "#ffffff" ||
            normalizeHex(p.value) === "#e5e7eb";
          return (
            <button
              key={p.value}
              type="button"
              onClick={() => onPick(p.value)}
              title={`${t(`color.${p.key}`)} · ${p.value.toUpperCase()}`}
              aria-label={t(`color.${p.key}`)}
              aria-pressed={selected}
              className={cn(
                "relative aspect-square w-full overflow-hidden rounded-[var(--r-2)] transition-transform",
                "hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--color-ink))]",
                selected &&
                  "outline outline-2 outline-[hsl(var(--color-ink))] outline-offset-[1px]"
              )}
              style={{
                background: p.value,
                boxShadow: needsHairline
                  ? "inset 0 0 0 1px rgba(0,0,0,0.12)"
                  : undefined,
              }}
            />
          );
        })}
      </div>
    </div>
  );
};

const RecentColors: React.FC<{
  colors: string[];
  active: string;
  onPick: (hex: string) => void;
}> = ({ colors, active, onPick }) => {
  if (colors.length === 0) return null;
  const norm = normalizeHex(active);
  return (
    <div className="flex items-center gap-1.5">
      {colors.map((c, i) => {
        const selected = normalizeHex(c) === norm;
        return (
          <button
            key={`${c}-${i}`}
            type="button"
            onClick={() => onPick(c)}
            title={c.toUpperCase()}
            className={cn(
              "h-5 w-5 shrink-0 rounded-[var(--r-2)] transition-transform hover:scale-110",
              selected &&
                "outline outline-2 outline-[hsl(var(--color-ink))] outline-offset-[1px]"
            )}
            style={{
              background: c,
              boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.1)",
            }}
          />
        );
      })}
    </div>
  );
};

export const VisibleWatermarkPanel: React.FC = () => {
  const globalConfig = useLumarkStore((s) => s.visibleConfig);
  const setGlobalConfig = useLumarkStore((s) => s.setVisibleConfig);
  const selectedPath = useLumarkStore((s) => s.selectedImagePath);
  const imageOverrides = useLumarkStore((s) => s.imageOverrides);
  const setImageOverride = useLumarkStore((s) => s.setImageOverride);
  const recentColors = useLumarkStore((s) => s.recentColors);
  const pushRecentColor = useLumarkStore((s) => s.pushRecentColor);
  const canvasPipetteTarget = useLumarkStore((s) => s.canvasPipetteTarget);
  const setCanvasPipetteTarget = useLumarkStore((s) => s.setCanvasPipetteTarget);
  const image = useLumarkStore((s) =>
    s.images.find((img) => img.path === s.selectedImagePath)
  );
  const engineReady = useEngineReady();
  const t = useT();

  const hasOverride = selectedPath ? selectedPath in imageOverrides : false;
  const override = selectedPath ? imageOverrides[selectedPath] : undefined;
  const config = hasOverride
    ? { ...globalConfig, ...override }
    : globalConfig;
  const setConfig = useCallback(
    (patch: Partial<typeof globalConfig>) => {
      if (hasOverride && selectedPath) {
        setImageOverride(selectedPath, patch);
      } else {
        setGlobalConfig(patch);
      }
    },
    [hasOverride, selectedPath, setGlobalConfig, setImageOverride]
  );

  const isCustom = isCustomPosition(config.position);
  const strokeOn = config.strokeWidth > 0;
  const autoInk = config.ink === "auto";

  const undrawable = engineReady ? undrawableCharacters(config.visibleMarkText) : "";
  const token = tokensIn(config.visibleMarkText)[0];
  const textProblem = undrawable
    ? t("export.cannotDraw", { characters: undrawable })
    : token
      ? t("export.fillToken", { token: `{${token}}` })
      : undefined;

  const handleColorChange = useCallback(
    (c: string) => {
      setConfig({ color: c });
      pushRecentColor(c);
    },
    [setConfig, pushRecentColor]
  );

  const handleStrokeColorChange = useCallback(
    (c: string) => {
      setConfig({ strokeColor: c });
      pushRecentColor(c);
    },
    [setConfig, pushRecentColor]
  );

  return (
    <div className="flex min-w-0 flex-col">
      <section className="insp-section">
        <h3 className="insp-section-label">{t("inspector.text")}</h3>
        <Textarea
          aria-label={t("inspector.text")}
          placeholder={t("inspector.textPlaceholder")}
          value={config.visibleMarkText}
          onChange={(e) => setConfig({ visibleMarkText: e.target.value })}
          description={t("inspector.textHint")}
          error={textProblem}
        />
      </section>

      <section className="insp-section">
        <h3 className="insp-section-label">{t("looks.title")}</h3>
        <LookPicker image={image} config={config} onChoose={setConfig} />
        <p className="t-meta mt-2 text-[11.5px]">{t("looks.hint")}</p>
      </section>

      <section className="insp-section">
        <h3 className="insp-section-label">{t("inspector.style")}</h3>
        <div className="flex flex-col gap-5">
          <Slider
            label={t("inspector.fontSize")}
            value={config.fontSize}
            min={8}
            max={120}
            onChange={(v) => setConfig({ fontSize: v })}
          />

          <Switch
            label={t("inspector.autoInk")}
            description={t("inspector.autoInkHint")}
            checked={autoInk}
            onChange={(checked) => setConfig({ ink: checked ? "auto" : "fixed" })}
          />

          {!autoInk && (
            <>
              <ColorField
                label={t("inspector.color")}
                value={config.color}
                onChange={handleColorChange}
                onCanvasPick={() => {
                  setCanvasPipetteTarget((hex: string) => {
                    handleColorChange(hex);
                  });
                }}
                canvasPickActive={canvasPipetteTarget !== null}
              />

              <Palette
                active={config.color}
                onPick={handleColorChange}
                label={t("inspector.palette")}
              />

              <RecentColors
                colors={recentColors}
                active={config.color}
                onPick={handleColorChange}
              />
            </>
          )}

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
            shiftSnap={15}
            unit="°"
            onChange={(v) => setConfig({ rotation: v })}
          />
        </div>
      </section>

      {!autoInk && (
        <section className="insp-section">
          <div className="flex items-baseline justify-between">
            <h3 className="insp-section-label">{t("inspector.stroke")}</h3>
            <span
              className={cn(
                "t-num text-[10.5px] font-medium uppercase tracking-wide",
                strokeOn
                  ? "text-[hsl(var(--color-text-2))]"
                  : "text-[hsl(var(--color-text-4))]"
              )}
            >
              {strokeOn ? t("inspector.strokeOn") : t("inspector.strokeOff")}
            </span>
          </div>
          <p className="t-meta mb-3 text-[11.5px]">{t("inspector.strokeHint")}</p>
          <div className="flex flex-col gap-5">
            <Slider
              label={t("inspector.strokeWidth")}
              value={config.strokeWidth}
              min={0}
              max={8}
              unit="px"
              onChange={(v) => setConfig({ strokeWidth: v })}
            />

            <ColorField
              label={t("inspector.strokeColor")}
              value={config.strokeColor}
              onChange={handleStrokeColorChange}
              onCanvasPick={() => {
                setCanvasPipetteTarget((hex: string) => {
                  handleStrokeColorChange(hex);
                });
              }}
              canvasPickActive={canvasPipetteTarget !== null}
            />

            <Palette
              active={config.strokeColor}
              onPick={handleStrokeColorChange}
              label={t("inspector.palette")}
            />

            <RecentColors
              colors={recentColors}
              active={config.strokeColor}
              onPick={handleStrokeColorChange}
            />

            <Slider
              label={t("inspector.strokeOpacity")}
              value={config.strokeOpacity}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => setConfig({ strokeOpacity: v })}
            />
          </div>
        </section>
      )}

      <section className="insp-section">
        <h3 className="insp-section-label">{t("inspector.tile")}</h3>
        <Switch
          label={t("inspector.tileEnable")}
          description={t("inspector.tileHint")}
          checked={config.tile.enabled}
          onChange={(checked) =>
            setConfig({ tile: { ...config.tile, enabled: checked } })
          }
        />
        {config.tile.enabled && (
          <div className="mt-4">
            <Slider
              label={t("inspector.tileSpacing")}
              value={config.tile.spacing}
              min={0}
              max={400}
              unit="px"
              onChange={(v) =>
                setConfig({ tile: { ...config.tile, spacing: v } })
              }
            />
          </div>
        )}
      </section>

      <section className="insp-section">
        <div className="flex items-baseline justify-between">
          <h3 className="insp-section-label">{t("inspector.placement")}</h3>
          {isCustom && (
            <span className="t-num text-[10.5px] font-medium uppercase tracking-wide text-[hsl(var(--color-text-2))]">
              {t("inspector.positionCustom")}
            </span>
          )}
        </div>
        {isCustom && (
          <p className="t-meta mb-3 text-[11.5px]">
            {t("inspector.positionCustomHint")}
          </p>
        )}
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
              onChange={(v) => setConfig({ margin: v })}
              disabled={isCustom || config.tile.enabled}
            />
            {isCustom && !config.tile.enabled && (
              <p className="t-meta mt-2 text-[11px]">
                {t("inspector.marginIgnoredCustom")}
              </p>
            )}
            {config.tile.enabled && (
              <p className="t-meta mt-2 text-[11px]">
                {t("inspector.tileIgnoresPlacement")}
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
