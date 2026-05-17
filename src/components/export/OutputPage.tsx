import React, { useCallback, useMemo } from "react";
import { useLumarkStore } from "../../lib/store";
import { openFolderDialog } from "../../lib/tauri";
import { Select } from "../ui/Select";
import { Slider } from "../ui/Slider";
import { Input } from "../ui/Input";
import { Switch } from "../ui/Switch";
import { Button } from "../ui/Button";
import { useT } from "../../lib/i18n";
import { cn } from "../../lib/utils";
import type { OutputFormat, FilenameRule } from "../../lib/types";
import { Check, FolderOpen } from "lucide-react";

const FILENAME_OPTIONS = [
  { value: "original_lumark", label: "{original}_lumark" },
  { value: "original_date", label: "{original}_{date}" },
  { value: "prefix_original", label: "{prefix}_{original}" },
  { value: "original_suffix", label: "{original}_{suffix}" },
];

function previewName(
  rule: FilenameRule,
  custom: string,
  ext: string
): string {
  const sample = "IMG_0421";
  const today = new Date().toISOString().slice(0, 10);
  switch (rule) {
    case "original_lumark":
      return `${sample}_lumark.${ext}`;
    case "original_date":
      return `${sample}_${today}.${ext}`;
    case "prefix_original":
      return `${custom || "lumark"}_${sample}.${ext}`;
    case "original_suffix":
      return `${sample}_${custom || "lumark"}.${ext}`;
  }
}

export const OutputPage: React.FC = () => {
  const config = useLumarkStore((s) => s.exportConfig);
  const setConfig = useLumarkStore((s) => s.setExportConfig);
  const invisibleEnabled = useLumarkStore((s) => s.invisibleConfig.enabled);
  const images = useLumarkStore((s) => s.images);
  const t = useT();

  const effectiveFormat = invisibleEnabled ? "png" : config.format;
  const isQualityDisabled =
    effectiveFormat === "png" || effectiveFormat === "webp";

  const filenamePreview = useMemo(
    () => previewName(config.filenameRule, config.filenameCustom, effectiveFormat),
    [config.filenameRule, config.filenameCustom, effectiveFormat]
  );

  const FORMAT_OPTIONS: {
    value: OutputFormat;
    label: string;
    note: string;
  }[] = [
    { value: "png", label: t("output.formatPng"), note: t("output.formatPngNote") },
    { value: "jpg", label: t("output.formatJpg"), note: t("output.formatJpgNote") },
    { value: "webp", label: t("output.formatWebp"), note: t("output.formatWebpNote") },
  ];

  const handlePickFolder = useCallback(async () => {
    try {
      const dir = await openFolderDialog();
      if (dir) setConfig({ outputDir: dir });
    } catch (err) {
      console.error("Failed to pick folder:", err);
    }
  }, [setConfig]);

  const imageWord =
    images.length === 1 ? t("action.image") : t("action.images");

  return (
    <div className="page-inner">
      {/* Header */}
      <header className="flex flex-col gap-3">
        <span className="t-kicker">{t("output.kicker")}</span>
        <h1 className="t-display">{t("output.title")}</h1>
        <p className="t-body max-w-[520px] text-[13.5px] leading-[1.65]">
          {t("output.body")}
        </p>
      </header>

      <div className="pg-stack mt-10 border-t border-[hsl(var(--color-hairline-soft))]">
        {/* Destination */}
        <div className="pg-row">
          <div className="min-w-0 max-w-[240px]">
            <h2 className="t-h2">{t("output.destination")}</h2>
            <p className="t-meta mt-1 text-[12px]">
              {t("output.destinationHint")}
            </p>
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="field-surface flex h-9 flex-1 items-center rounded-[var(--r-3)] px-3 text-[13px] text-[hsl(var(--color-text))]">
              <span className="truncate">
                {config.outputDir || (
                  <span className="text-[hsl(var(--color-text-4))]">
                    {t("output.notSelected")}
                  </span>
                )}
              </span>
            </div>
            <Button variant="secondary" size="md" onClick={handlePickFolder}>
              <FolderOpen size={13} />
              {t("output.choose")}
            </Button>
          </div>
        </div>

        {/* Format */}
        <div className="pg-row">
          <div className="min-w-0 max-w-[240px]">
            <h2 className="t-h2">{t("output.format")}</h2>
            <p className="t-meta mt-1 text-[12px]">{t("output.formatHint")}</p>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div className="grid grid-cols-3 gap-2.5">
              {FORMAT_OPTIONS.map((option) => {
                const active = config.format === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setConfig({ format: option.value })}
                    className={cn(
                      "group relative flex min-w-0 flex-col gap-1.5 rounded-[var(--r-4)] border px-5 py-4 text-left transition-all duration-[var(--t-fast)]",
                      active
                        ? "border-[hsl(var(--color-ink))] bg-[hsl(var(--color-surface))]"
                        : "border-[hsl(var(--color-hairline))] bg-[hsl(var(--color-field))] hover:border-[hsl(var(--color-hairline-strong))] hover:bg-[hsl(var(--color-surface))]"
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "text-[13.5px] font-semibold tracking-tight",
                          active
                            ? "text-[hsl(var(--color-text))]"
                            : "text-[hsl(var(--color-text-2))]"
                        )}
                      >
                        {option.label}
                      </span>
                      {active && (
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[hsl(var(--color-ink))] text-[hsl(var(--color-text-on-ink))]">
                          <Check size={10} strokeWidth={2.8} />
                        </span>
                      )}
                    </span>
                    <span className="t-meta text-[11.5px]">{option.note}</span>
                  </button>
                );
              })}
            </div>
            <div className="pt-1">
              <Slider
                label={t("output.quality")}
                value={config.quality}
                min={1}
                max={100}
                unit="%"
                disabled={isQualityDisabled}
                onChange={(v) => setConfig({ quality: v })}
              />
              {effectiveFormat === "webp" && (
                <p className="t-meta mt-2 text-[11px]">
                  {t("output.webpLossless")}
                </p>
              )}
              {effectiveFormat === "png" && (
                <p className="t-meta mt-2 text-[11px]">
                  {t("output.pngLossless")}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Filename */}
        <div className="pg-row">
          <div className="min-w-0 max-w-[240px]">
            <h2 className="t-h2">{t("output.filename")}</h2>
            <p className="t-meta mt-1 text-[12px]">{t("output.filenameHint")}</p>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <Select
              value={config.filenameRule}
              options={FILENAME_OPTIONS}
              onChange={(v) => setConfig({ filenameRule: v as FilenameRule })}
            />
            {(config.filenameRule === "prefix_original" ||
              config.filenameRule === "original_suffix") && (
              <Input
                label={
                  config.filenameRule === "prefix_original"
                    ? t("output.prefix")
                    : t("output.suffix")
                }
                value={config.filenameCustom}
                onChange={(e) => setConfig({ filenameCustom: e.target.value })}
                placeholder="lumark"
              />
            )}
            <div className="flex items-center gap-2.5 rounded-[var(--r-3)] bg-[hsl(var(--color-surface-2))] px-3.5 py-2.5 text-[11.5px]">
              <span className="t-meta text-[11px] text-[hsl(var(--color-text-3))]">
                {t("output.filenameExample")}
              </span>
              <span className="t-mono truncate text-[12px] text-[hsl(var(--color-text))]">
                {filenamePreview}
              </span>
            </div>
          </div>
        </div>

        {/* EXIF */}
        <div className="pg-row">
          <div className="min-w-0 max-w-[240px]">
            <h2 className="t-h2">{t("output.metadata")}</h2>
            <p className="t-meta mt-1 text-[12px]">{t("output.metadataHint")}</p>
          </div>
          <div className="flex min-w-0 flex-1 items-center">
            <Switch
              label={t("output.exifLabel")}
              description={t("output.exifHint")}
              checked={false}
              disabled
              onChange={() => {}}
            />
          </div>
        </div>
      </div>

      {/* Summary footer */}
      <div className="mt-10 rounded-[var(--r-5)] border border-[hsl(var(--color-hairline))] bg-[hsl(var(--color-surface))] p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="t-h3">{t("output.readyTitle")}</p>
            <p className="t-meta mt-1.5 text-[12px] leading-[1.6]">
              {images.length > 0
                ? t("output.readyQueued", {
                    count: images.length,
                    imageWord,
                    format: effectiveFormat.toUpperCase(),
                    filename: filenamePreview,
                  })
                : t("output.readyEmpty")}
            </p>
          </div>
          <Button
            variant="primary"
            size="md"
            disabled
            title={t("action.exportComing")}
          >
            {t("action.export")}
          </Button>
        </div>
      </div>
    </div>
  );
};
