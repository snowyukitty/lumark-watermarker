import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLumarkStore } from "../../lib/store";
import { openFolderDialog, revealInOs, estimateFileSize, planExport } from "../../lib/tauri";
import { useExport } from "../../lib/useExport";
import { Select } from "../ui/Select";
import { Slider } from "../ui/Slider";
import { Input } from "../ui/Input";
import { Switch } from "../ui/Switch";
import { Button } from "../ui/Button";
import { useT } from "../../lib/i18n";
import { cn, formatFileSize } from "../../lib/utils";
import type { OutputFormat, FilenameRule } from "../../lib/types";
import {
  AlertTriangle,
  Check,
  ExternalLink,
  FolderOpen,
  Loader2,
} from "lucide-react";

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
  // Mirrors `crates/engine/src/export.rs::build_output_path`
  // (`%Y-%m-%d_%H-%M-%S`). Including HH-MM-SS so re-exporting
  // the same image within the same minute doesn't silently
  // collide.
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp =
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` +
    `_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  switch (rule) {
    case "original_lumark":
      return `${sample}_lumark.${ext}`;
    case "original_date":
      return `${sample}_${stamp}.${ext}`;
    case "prefix_original":
      return `${custom || "lumark"}_${sample}.${ext}`;
    case "original_suffix":
      return `${sample}_${custom || "lumark"}.${ext}`;
  }
}

export const OutputPage: React.FC = () => {
  const config = useLumarkStore((s) => s.exportConfig);
  const setConfig = useLumarkStore((s) => s.setExportConfig);
  const invisibleConfig = useLumarkStore((s) => s.invisibleConfig);
  const visibleConfig = useLumarkStore((s) => s.visibleConfig);
  const imageOverrides = useLumarkStore((s) => s.imageOverrides);
  const imageWatermarkConfig = useLumarkStore((s) => s.imageWatermarkConfig);
  const logoPath = useLumarkStore((s) => s.logoPath);
  const clearExportRun = useLumarkStore((s) => s.clearExportRun);
  const t = useT();

  const { images, eligibility, startExport, exportRun, effectiveFormat, cancelExport, cancelRequested, retryFailed, canRetry } = useExport();

  const hiddenMarkPresent =
    invisibleConfig.enabled &&
    invisibleConfig.mode === "embed" &&
    invisibleConfig.hiddenMarkText.trim().length > 0;

  const [sizeEstimate, setSizeEstimate] = useState<number | null>(null);
  const estimateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firstImagePath = images.length > 0 ? images[0].path : null;

  useEffect(() => {
    setSizeEstimate(null);
    if (!firstImagePath) return;
    let cancelled = false;
    if (estimateTimerRef.current) clearTimeout(estimateTimerRef.current);
    estimateTimerRef.current = setTimeout(() => {
      estimateFileSize(firstImagePath, { ...visibleConfig, ...imageOverrides[firstImagePath] }, imageWatermarkConfig, logoPath || null, invisibleConfig, config)
        .then((bytes) => { if (!cancelled) setSizeEstimate(bytes); })
        .catch(() => { if (!cancelled) setSizeEstimate(null); });
    }, 500);
    return () => {
      cancelled = true;
      if (estimateTimerRef.current) clearTimeout(estimateTimerRef.current);
    };
  }, [firstImagePath, config, visibleConfig, imageOverrides, imageWatermarkConfig, logoPath, invisibleConfig]);

  const isQualityDisabled =
    effectiveFormat === "png" || effectiveFormat === "webp";

  const filenamePreview = useMemo(
    () => previewName(config.filenameRule, config.filenameCustom, effectiveFormat),
    [config.filenameRule, config.filenameCustom, effectiveFormat]
  );

  const pathsKey = JSON.stringify(images.map((image) => image.path));
  const [plan, setPlan] = useState<Awaited<ReturnType<typeof planExport>>>([]);
  const [planError, setPlanError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    setPlan([]); setPlanError(null);
    if (!config.outputDir || !images.length) return;
    const timer = setTimeout(() => {
      planExport(JSON.parse(pathsKey), config, invisibleConfig)
        .then((value) => { if (!cancelled) setPlan(value); })
        .catch((error) => { if (!cancelled) setPlanError(String(error)); });
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [pathsKey, config, invisibleConfig, exportRun.active]);

  const handlePickFolder = useCallback(async () => {
    try {
      const dir = await openFolderDialog();
      if (dir) setConfig({ outputDir: dir });
    } catch (err) {
      console.error("Failed to pick folder:", err);
    }
  }, [setConfig]);

  const FORMAT_OPTIONS: { value: OutputFormat; label: string; note: string }[] =
    [
      { value: "png", label: t("output.formatPng"), note: t("output.formatPngNote") },
      { value: "jpg", label: t("output.formatJpg"), note: t("output.formatJpgNote") },
      { value: "webp", label: t("output.formatWebp"), note: t("output.formatWebpNote") },
      { value: "pdf", label: t("output.formatPdf"), note: t("output.formatPdfNote") },
    ];

  const imageWord =
    images.length === 1 ? t("action.image") : t("action.images");

  const okCount = exportRun.results.filter((r) => r.success).length;
  const hasResults = exportRun.results.length > 0;
  const exporting = exportRun.active;
  const progress = exportRun.progress;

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
              <span className="truncate" title={config.outputDir || ""}>
                {config.outputDir || (
                  <span className="text-[hsl(var(--color-text-4))]">
                    {t("output.notSelected")}
                  </span>
                )}
              </span>
            </div>
            {config.outputDir && (
              <Button
                variant="secondary"
                size="md"
                title={t("export.openFolder")}
                onClick={() => {
                  revealInOs(useLumarkStore.getState().exportSnapshot?.exportConfig.outputDir ?? config.outputDir).catch((e) =>
                    console.error("reveal failed:", e)
                  );
                }}
              >
                <ExternalLink size={13} />
              </Button>
            )}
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
            <div className="grid grid-cols-2 gap-2.5 min-[760px]:grid-cols-4">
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
              {sizeEstimate !== null && (
                <p className="t-num mt-2 text-[11px] text-[hsl(var(--color-text-2))]">
                  {t("output.sizeEstimate", { size: formatFileSize(sizeEstimate), name: images[0]?.name ?? "" })}
                </p>
              )}
              {config.format === "webp" && (
                <p className="t-meta mt-2 text-[11px]">
                  {t("output.webpLossless")}
                </p>
              )}
              {config.format === "png" && (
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

      {/* Hidden mark note */}
      {hiddenMarkPresent && (
        <div className="mt-6 flex items-start gap-2.5 rounded-[var(--r-4)] border border-[hsl(var(--color-hairline))] bg-[hsl(var(--color-surface-2))] px-4 py-3 text-[12px] text-[hsl(var(--color-text-2))]">
          <AlertTriangle
            size={13}
            className="mt-0.5 shrink-0 text-[hsl(var(--color-text-3))]"
          />
          <p className="min-w-0 leading-[1.5]">
            {t("export.hiddenMarkNote")}
          </p>
        </div>
      )}

      {(plan.length > 0 || planError) && <section className="mt-6 min-w-0">
        <h3 className="t-h3">{t("output.plan")}</h3>
        <p className="t-meta mt-1">{t("output.keepBoth")}</p>
        {planError && <p role="alert" className="t-meta break-words">{planError}</p>}
        <ul className="mt-2 max-h-48 overflow-auto">
          {plan.map((row) => <li key={row.sourcePath} className="t-mono truncate text-[11px]" title={`${row.sourcePath} → ${row.outputPath}`}>
            {row.sourcePath.split(/[/\\]/).pop()} → {row.outputPath.split(/[/\\]/).pop()}
          </li>)}
        </ul>
      </section>}

      {/* Summary footer — the real export trigger */}
      <div className="mt-8 rounded-[var(--r-5)] border border-[hsl(var(--color-hairline))] bg-[hsl(var(--color-surface))] p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="t-h3">
              {exporting
                ? t("action.exporting")
                : hasResults
                  ? t("export.summary", {
                      ok: okCount,
                      total: exportRun.results.length,
                    })
                  : eligibility.ok
                    ? t("output.readyTitle")
                    : t(eligibility.reasonKey)}
            </p>
            <p className="t-meta mt-1.5 text-[12px] leading-[1.6]">
              {exporting && progress
                ? t("export.progress", {
                    current: progress.current,
                    total: progress.total,
                  })
                : images.length > 0
                  ? t("output.readyQueued", {
                      count: images.length,
                      imageWord,
                      format: effectiveFormat.toUpperCase(),
                      filename: filenamePreview,
                    })
                  : t("output.readyEmpty")}
            </p>
          </div>
          {exporting && <Button variant="secondary" size="sm" onClick={cancelExport} disabled={cancelRequested}>
            {t(cancelRequested ? "export.cancelling" : "export.cancel")}
          </Button>}
          <Button
            variant="primary"
            size="md"
            disabled={!eligibility.ok || exporting}
            onClick={startExport}
            title={!eligibility.ok ? t(eligibility.reasonKey) : undefined}
          >
            {exporting ? (
              <>
                <Loader2 size={13} className="animate-spin" />
                {t("action.exporting")}
              </>
            ) : (
              t("action.export")
            )}
          </Button>
        </div>

        {/* Per-image result strip */}
        {(exporting || hasResults || exportRun.error) && (
          <div className="mt-4 border-t border-[hsl(var(--color-hairline-soft))] pt-3">
            {exportRun.error && (
              <div className="mb-2 flex items-start gap-2 rounded-[var(--r-3)] border border-[hsl(var(--color-danger)/0.3)] bg-[hsl(var(--color-danger-tint))] px-3 py-2 text-[12px] text-[hsl(var(--color-danger))]">
                <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                <span className="min-w-0 break-words">
                  {t("export.error")}: {exportRun.error}
                </span>
              </div>
            )}
            {exporting && <p role="status" className="t-meta mt-2">{t("export.snapshotHint")}</p>}
            <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
              {exportRun.results.map((r) => (
                <li
                  key={r.sourcePath}
                  className="flex min-w-0 items-center gap-2 text-[11.5px]"
                >
                  {r.success ? (
                    <Check
                      size={11}
                      strokeWidth={2.4}
                      className="shrink-0 text-[hsl(var(--color-positive))]"
                    />
                  ) : (
                    <AlertTriangle
                      size={11}
                      className="shrink-0 text-[hsl(var(--color-danger))]"
                    />
                  )}
                  <span title={r.success ? r.outputPath : r.sourcePath} className="t-mono min-w-0 truncate text-[hsl(var(--color-text-2))]">
                    {r.success ? r.outputPath : r.sourcePath}
                  </span>
                  {!r.success && r.error && (
                    <span className="min-w-0 break-words text-[hsl(var(--color-danger))]">
                      · {r.error}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {hasResults && !exporting && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {canRetry && <Button variant="secondary" size="sm" onClick={retryFailed}>{t("export.retryFailed")}</Button>}
                <Button variant="ghost" size="sm" onClick={clearExportRun}>
                  {t("export.clearResults")}
                </Button>
                {okCount > 0 && config.outputDir && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      revealInOs(useLumarkStore.getState().exportSnapshot?.exportConfig.outputDir ?? config.outputDir).catch((e) =>
                        console.error("reveal failed:", e)
                      );
                    }}
                  >
                    <ExternalLink size={11} />
                    {t("export.openFolder")}
                  </Button>
                )}
                {eligibility.ok && (
                  <Button variant="secondary" size="sm" onClick={startExport}>
                    {t("export.runAgain")}
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
