import React from "react";
import { useLumarkStore } from "../../lib/store";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { useT } from "../../lib/i18n";

export const TaskBar: React.FC = () => {
  const images = useLumarkStore((s) => s.images);
  const format = useLumarkStore((s) => s.exportConfig.format);
  const invisibleEnabled = useLumarkStore((s) => s.invisibleConfig.enabled);
  const t = useT();

  const count = images.length;
  const effectiveFormat = invisibleEnabled ? "png" : format;
  const formatWarning = invisibleEnabled && format !== "png";
  const imageWord = count === 1 ? t("action.image") : t("action.images");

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
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <span className="hidden text-[11px] text-[hsl(var(--color-text-3))] min-[1280px]:inline">
          {t("action.exportComing")}
        </span>
        <Button
          variant="primary"
          size="sm"
          disabled
          title={t("action.exportComing")}
        >
          {t("action.export")}
        </Button>
      </div>
    </div>
  );
};
