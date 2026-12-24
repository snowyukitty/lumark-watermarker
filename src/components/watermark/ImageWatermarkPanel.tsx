import React, { useCallback, useEffect, useState } from "react";
import { useLumarkStore } from "../../lib/store";
import { Switch } from "../ui/Switch";
import { Slider } from "../ui/Slider";
import { PositionGrid } from "./PositionGrid";
import { translate, useT } from "../../lib/i18n";
import { cn } from "../../lib/utils";
import { loadWatermarkImageBytes } from "../../lib/tauri";
import { openImageDialog } from "../../lib/tauri";
import {
  setWasmWatermarkImage,
  clearWasmWatermarkImage,
  ensureEngineReady,
} from "../../lib/wasmEngine";
import type { WatermarkAnchor } from "../../lib/types";
import { ChevronDown, ImagePlus, Trash2 } from "lucide-react";

export const ImageWatermarkPanel: React.FC = () => {
  const config = useLumarkStore((s) => s.imageWatermarkConfig);
  const setConfig = useLumarkStore((s) => s.setImageWatermarkConfig);
  const logoPath = useLumarkStore((s) => s.logoPath);
  const setLogoPath = useLumarkStore((s) => s.setLogoPath);
  const bumpLogoRevision = useLumarkStore((s) => s.bumpLogoRevision);
  const pushToast = useLumarkStore((s) => s.pushToast);
  const t = useT();

  const [open, setOpen] = useState(false);
  const [logoName, setLogoName] = useState<string>("");
  const [loading, setLoading] = useState(false);

  // Load logo bytes into WASM when logoPath changes (including on
  // app restart when the persisted path is restored).
  useEffect(() => {
    if (!logoPath) {
      clearWasmWatermarkImage();
      bumpLogoRevision();
      setLogoName("");
      return;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        await ensureEngineReady();
        const result = await loadWatermarkImageBytes(logoPath);
        if (cancelled) return;
        setWasmWatermarkImage(
          new Uint8Array(result.rgba),
          result.width,
          result.height
        );
        bumpLogoRevision();
        const name = logoPath.replace(/\\/g, "/").split("/").pop() ?? logoPath;
        setLogoName(name);
      } catch {
        if (cancelled) return;
        clearWasmWatermarkImage();
        setLogoName("");
        setLogoPath("");
        pushToast({
          kind: "error",
          message: translate(useLumarkStore.getState().settings.language, "imageWm.loadFailed", {
            name: logoPath.split(/[\\/]/).pop() ?? logoPath,
          }),
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [logoPath, setLogoPath, bumpLogoRevision, pushToast]);

  const handleChooseLogo = useCallback(async () => {
    const paths = await openImageDialog();
    if (!paths || paths.length === 0) return;
    setLogoPath(paths[0]);
    // Choosing a logo means wanting to see it.
    setConfig({ enabled: true });
  }, [setLogoPath, setConfig]);

  const handleRemoveLogo = useCallback(() => {
    setLogoPath("");
    clearWasmWatermarkImage();
    setLogoName("");
  }, [setLogoPath]);

  const handlePositionChange = useCallback(
    (pos: WatermarkAnchor) => setConfig({ position: pos }),
    [setConfig]
  );

  return (
    <section className="border-t border-[hsl(var(--color-hairline))]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-[hsl(var(--color-surface-hover))]"
      >
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="text-[13px] font-medium text-[hsl(var(--color-text))]">
            {t("imageWm.title")}
          </span>
        </div>
        <ChevronDown
          size={13}
          className={cn(
            "shrink-0 text-[hsl(var(--color-text-3))] transition-transform duration-[var(--t-med)]",
            open && "rotate-180"
          )}
        />
      </button>

      {open && (
        <div className="anim-fade flex flex-col gap-4 px-5 pb-5">
          <Switch
            label={t("imageWm.enable")}
            description={t("imageWm.enableHint")}
            checked={config.enabled}
            onChange={(checked) => setConfig({ enabled: checked })}
          />

          {/* Logo picker */}
          <div className="flex flex-col gap-2">
            {logoName ? (
              <div className="flex items-center gap-2 rounded-[var(--r-3)] bg-[hsl(var(--color-surface-2))] px-3 py-2">
                <ImagePlus
                  size={14}
                  className="shrink-0 text-[hsl(var(--color-text-3))]"
                />
                <span className="min-w-0 truncate text-[12px] text-[hsl(var(--color-text-2))]">
                  {logoName}
                </span>
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  className="ml-auto shrink-0 rounded p-1 text-[hsl(var(--color-text-3))] transition-colors hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text))]"
                  title={t("imageWm.removeLogo")}
                  aria-label={t("imageWm.removeLogo")}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleChooseLogo}
                disabled={loading}
                className="flex items-center justify-center gap-2 rounded-[var(--r-3)] border border-dashed border-[hsl(var(--color-hairline))] px-3 py-3 text-[12px] text-[hsl(var(--color-text-3))] transition-colors hover:border-[hsl(var(--color-text-3))] hover:text-[hsl(var(--color-text-2))] disabled:opacity-50"
              >
                <ImagePlus size={14} />
                <span>
                  {loading ? "…" : t("imageWm.chooseLogo")}
                </span>
              </button>
            )}
          </div>

          <Slider
            label={t("imageWm.scale")}
            value={config.scale}
            min={10}
            max={200}
            unit="%"
            disabled={!config.enabled}
            onChange={(v) => setConfig({ scale: v })}
          />

          <Slider
            label={t("imageWm.opacity")}
            value={config.opacity}
            min={0}
            max={100}
            unit="%"
            disabled={!config.enabled}
            onChange={(v) => setConfig({ opacity: v })}
          />

          <PositionGrid value={config.position} onChange={handlePositionChange} />

          <Slider
            label={t("imageWm.margin")}
            value={config.margin}
            min={0}
            max={100}
            disabled={!config.enabled}
            onChange={(v) => setConfig({ margin: v })}
          />
        </div>
      )}
    </section>
  );
};
