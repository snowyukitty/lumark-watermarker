import React, { useState } from "react";
import { useLumarkStore } from "../../lib/store";
import { Switch } from "../ui/Switch";
import { Textarea } from "../ui/Textarea";
import { Select } from "../ui/Select";
import { Button } from "../ui/Button";
import { useT } from "../../lib/i18n";
import { cn } from "../../lib/utils";
import type { InvisibleWatermarkMode } from "../../lib/types";
import { ChevronDown, Info, FileSearch } from "lucide-react";
import { openImageDialog, extractHiddenMark } from "../../lib/tauri";

export const InvisibleWatermarkPanel: React.FC = () => {
  const config = useLumarkStore((s) => s.invisibleConfig);
  const setConfig = useLumarkStore((s) => s.setInvisibleConfig);
  const selectedImage = useLumarkStore((s) => s.selectedImagePath);
  const images = useLumarkStore((s) => s.images);
  const t = useT();

  const [open, setOpen] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extractResult, setExtractResult] = useState<string | null>(null);
  const [extractError, setExtractError] = useState<string | null>(null);

  const selectedItem = images.find((img) => img.path === selectedImage);
  const capacity =
    selectedItem && config.enabled && config.mode === "embed"
      ? Math.floor(
          ((selectedItem.width * selectedItem.height * 3) / 8 - 8) *
            // UTF-8 averages ~1-3 bytes per char; show conservative estimate
            0.5
        )
      : null;

  const MODE_OPTIONS = [
    { value: "embed", label: t("hidden.modeEmbed") },
    { value: "extract", label: t("hidden.modeExtract") },
  ];

  const handleExtract = async () => {
    setExtracting(true);
    setExtractResult(null);
    setExtractError(null);
    try {
      const paths = await openImageDialog();
      if (!paths || paths.length === 0) {
        setExtracting(false);
        return;
      }
      const text = await extractHiddenMark(paths[0]);
      setExtractResult(text);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setExtractError(msg);
    } finally {
      setExtracting(false);
    }
  };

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
            {t("hidden.title")}
          </span>
          <span className="text-[11px] text-[hsl(var(--color-text-3))]">
            {t("hidden.metaLsb")}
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
          <p className="t-meta text-[11.5px] leading-[1.55]">
            {t("hidden.about")}
          </p>

          <Switch
            label={t("hidden.enable")}
            description={t("hidden.enableHint")}
            checked={config.enabled}
            onChange={(checked) => setConfig({ enabled: checked })}
          />

          <Select
            label={t("hidden.mode")}
            value={config.mode}
            options={MODE_OPTIONS}
            disabled={!config.enabled}
            onChange={(value) =>
              setConfig({ mode: value as InvisibleWatermarkMode })
            }
          />

          {config.enabled && config.mode === "embed" && (
            <>
              <Textarea
                label={t("hidden.text")}
                placeholder={t("hidden.textPlaceholder")}
                value={config.hiddenMarkText}
                disabled={!config.enabled}
                onChange={(e) =>
                  setConfig({ hiddenMarkText: e.target.value })
                }
                description={t("hidden.textHint")}
              />

              {capacity !== null && capacity > 0 && (
                <p className="text-[11px] text-[hsl(var(--color-text-3))]">
                  {t("hidden.capacity", { bytes: capacity })}
                </p>
              )}

              <div className="flex items-start gap-2 rounded-[var(--r-3)] bg-[hsl(var(--color-surface-2))] p-3 text-[11.5px] leading-[1.5] text-[hsl(var(--color-text-2))]">
                <Info
                  size={13}
                  className="mt-0.5 shrink-0 text-[hsl(var(--color-text-3))]"
                />
                <p className="min-w-0">{t("hidden.pngNotice")}</p>
              </div>
            </>
          )}

          {config.enabled && config.mode === "extract" && (
            <div className="flex flex-col gap-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleExtract}
                disabled={extracting}
              >
                <FileSearch size={14} />
                {extracting
                  ? "…"
                  : t("hidden.extractChoose")}
              </Button>

              {extractResult !== null && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-medium text-[hsl(var(--color-text-2))]">
                    {t("hidden.extractResult")}
                  </span>
                  <div className="rounded-[var(--r-3)] border border-[hsl(var(--color-hairline))] bg-[hsl(var(--color-surface-2))] p-3 text-[12px] leading-[1.5] text-[hsl(var(--color-text))] select-all whitespace-pre-wrap break-words">
                    {extractResult}
                  </div>
                </div>
              )}

              {extractError !== null && (
                <div className="flex items-start gap-2 rounded-[var(--r-3)] bg-[hsl(var(--color-surface-2))] p-3 text-[11.5px] leading-[1.5] text-[hsl(var(--color-text-2))]">
                  <Info
                    size={13}
                    className="mt-0.5 shrink-0 text-[hsl(var(--color-danger,0_84%_60%))]"
                  />
                  <p className="min-w-0">
                    {extractError.includes("magic header")
                      ? t("hidden.extractEmpty")
                      : t("hidden.extractError", { error: extractError })}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
