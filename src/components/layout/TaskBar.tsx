import React, { useCallback } from "react";
import { useLumarkStore } from "../../lib/store";
import { useExport } from "../../lib/useExport";
import { openFolderDialog } from "../../lib/tauri";
import { Button } from "../ui/Button";
import { useT } from "../../lib/i18n";
import { FolderOpen, Loader2 } from "lucide-react";

export const TaskBar: React.FC = () => {
  const allImages = useLumarkStore((s) => s.images);
  const selectedPaths = useLumarkStore((s) => s.selectedPaths);
  const clearMultiSelect = useLumarkStore((s) => s.clearMultiSelect);
  const setExportConfig = useLumarkStore((s) => s.setExportConfig);
  const t = useT();

  const { eligibility, startExport, exportRun, effectiveFormat, runFormat, cancelExport, cancelRequested } = useExport();

  const hasSelection = !exportRun.active && selectedPaths.size > 0;
  const count = exportRun.active ? exportRun.progress?.total ?? 0 : hasSelection ? selectedPaths.size : allImages.length;
  const format = exportRun.active ? runFormat : effectiveFormat;
  const imageWord = count === 1 ? t("action.image") : t("action.images");
  const exporting = exportRun.active;

  const handlePickFolder = useCallback(async () => {
    try {
      const dir = await openFolderDialog();
      if (dir) setExportConfig({ outputDir: dir });
    } catch (err) {
      console.error("Failed to pick folder:", err);
    }
  }, [setExportConfig]);

  // When the only thing blocking export is a missing output folder,
  // expose the picker right here so the user doesn't have to detour
  // through the Output page just to choose a destination.
  const needsFolder =
    !eligibility.ok && eligibility.reasonKey === "export.needFolder";

  return (
    <div className="area-action region glass-panel flex h-[var(--actionbar-h)] min-w-0 items-center justify-between gap-3 divide-t divide-l px-4">
      <div className="flex min-w-0 items-center gap-2.5 text-[12px] text-[hsl(var(--color-text-2))]">
        <span className="t-num font-medium text-[hsl(var(--color-text))]">
          {count} {imageWord}
        </span>
        {hasSelection && (
          <button
            type="button"
            onClick={clearMultiSelect}
            className="text-[10.5px] font-medium text-[hsl(var(--color-text-3))] transition-colors hover:text-[hsl(var(--color-text))]"
          >
            {t("action.clearSelection")}
          </button>
        )}
        <span className="text-[hsl(var(--color-text-4))]">·</span>
        <span className="t-num font-medium uppercase tracking-wide text-[hsl(var(--color-text-2))]">
          {format}
        </span>
        {exporting && exportRun.progress && (
          <>
            <span className="text-[hsl(var(--color-text-4))]">·</span>
            <span className="t-num text-[hsl(var(--color-text-2))]">
              {t("export.progress", {
                current: exportRun.progress.current,
                total: exportRun.progress.total,
              })}
            </span>
          </>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-3">
        {exporting && <Button size="sm" variant="secondary" onClick={cancelExport} disabled={cancelRequested}>
          {t(cancelRequested ? "export.cancelling" : "export.cancel")}
        </Button>}
        {!eligibility.ok && !exporting && !needsFolder && (
          <span className="hidden text-[11px] text-[hsl(var(--color-text-3))] min-[1280px]:inline">
            {t(eligibility.reasonKey)}
          </span>
        )}
        {needsFolder && !exporting && (
          <Button
            variant="secondary"
            size="sm"
            onClick={handlePickFolder}
            title={t("export.needFolder")}
          >
            <FolderOpen size={11} />
            {t("output.choose")}
          </Button>
        )}
        <Button
          variant="primary"
          size="sm"
          disabled={!eligibility.ok || exporting}
          onClick={startExport}
          title={!eligibility.ok ? t(eligibility.reasonKey) : undefined}
        >
          {exporting && <Loader2 size={11} className="animate-spin" />}
          {exporting ? t("action.exporting") : t("action.export")}
        </Button>
      </div>
    </div>
  );
};
