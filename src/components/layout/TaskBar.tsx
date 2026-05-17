import React from "react";
import { useLumarkStore } from "../../lib/store";
import { useExport } from "../../lib/useExport";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { useT } from "../../lib/i18n";
import { Loader2 } from "lucide-react";

export const TaskBar: React.FC = () => {
  const images = useLumarkStore((s) => s.images);
  const format = useLumarkStore((s) => s.exportConfig.format);
  const invisibleEnabled = useLumarkStore((s) => s.invisibleConfig.enabled);
  const setSidebarPanel = useLumarkStore((s) => s.setSidebarPanel);
  const t = useT();

  const { eligibility, startExport, exportRun } = useExport();

  const count = images.length;
  const effectiveFormat = invisibleEnabled ? "png" : format;
  const formatWarning = invisibleEnabled && format !== "png";
  const imageWord = count === 1 ? t("action.image") : t("action.images");
  const exporting = exportRun.active;

  const handleClick = () => {
    if (eligibility.ok) {
      startExport();
    } else if (eligibility.reasonKey === "export.needFolder") {
      setSidebarPanel("output");
    }
  };

  return (
    <div className="area-action region region-sunken flex h-[var(--actionbar-h)] min-w-0 items-center justify-between gap-3 divide-t divide-l px-4">
      <div className="flex min-w-0 items-center gap-2.5 text-[12px] text-[hsl(var(--color-text-2))]">
        <span className="t-num font-medium text-[hsl(var(--color-text))]">
          {count} {imageWord}
        </span>
        <span className="text-[hsl(var(--color-text-4))]">·</span>
        <span className="t-num font-medium uppercase tracking-wide text-[hsl(var(--color-text-2))]">
          {effectiveFormat}
        </span>
        {formatWarning && (
          <Badge variant="warning" size="sm">
            {t("action.pngForced")}
          </Badge>
        )}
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
        {!eligibility.ok && !exporting && (
          <span className="hidden text-[11px] text-[hsl(var(--color-text-3))] min-[1280px]:inline">
            {t(eligibility.reasonKey)}
          </span>
        )}
        <Button
          variant="primary"
          size="sm"
          disabled={!eligibility.ok || exporting}
          onClick={handleClick}
          title={!eligibility.ok ? t(eligibility.reasonKey) : undefined}
        >
          {exporting && <Loader2 size={11} className="animate-spin" />}
          {exporting ? t("action.exporting") : t("action.export")}
        </Button>
      </div>
    </div>
  );
};
