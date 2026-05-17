import React, { useState } from "react";
import { useLumarkStore } from "../../lib/store";
import { Switch } from "../ui/Switch";
import { Textarea } from "../ui/Textarea";
import { Select } from "../ui/Select";
import { useT } from "../../lib/i18n";
import { cn } from "../../lib/utils";
import type { InvisibleWatermarkMode } from "../../lib/types";
import { ChevronDown, AlertTriangle } from "lucide-react";

export const InvisibleWatermarkPanel: React.FC = () => {
  const config = useLumarkStore((s) => s.invisibleConfig);
  const setConfig = useLumarkStore((s) => s.setInvisibleConfig);
  const exportFormat = useLumarkStore((s) => s.exportConfig.format);
  const t = useT();

  const [open, setOpen] = useState(false);
  const isPng = exportFormat === "png";

  const MODE_OPTIONS = [
    { value: "embed", label: t("hidden.modeEmbed") },
    { value: "extract", label: t("hidden.modeExtract") },
  ];

  return (
    <section className="border-t border-[hsl(var(--color-hairline))]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-[hsl(var(--color-surface-hover))]"
      >
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="text-[13px] font-medium text-[hsl(var(--color-text))]">
            {t("hidden.title")}
          </span>
          <span className="text-[11px] text-[hsl(var(--color-text-3))]">
            {t("hidden.metaBeta")}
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

          <Textarea
            label={t("hidden.text")}
            placeholder={t("hidden.textPlaceholder")}
            value={config.hiddenMarkText}
            disabled={!config.enabled || config.mode === "extract"}
            onChange={(e) => setConfig({ hiddenMarkText: e.target.value })}
            description={t("hidden.textHint")}
          />

          {config.enabled && config.mode === "embed" && !isPng && (
            <div className="flex items-start gap-2 rounded-[var(--r-3)] bg-[hsl(var(--color-warn-tint))] p-3 text-[11.5px] leading-[1.5] text-[hsl(var(--color-warn))]">
              <AlertTriangle size={13} className="mt-0.5 shrink-0" />
              <p className="min-w-0">
                {t("hidden.pngForcedBody", { format: exportFormat.toUpperCase() })}
              </p>
            </div>
          )}

          {config.enabled && config.mode === "extract" && (
            <div className="flex items-start gap-2 rounded-[var(--r-3)] bg-[hsl(var(--color-surface-2))] p-3 text-[11.5px] leading-[1.5] text-[hsl(var(--color-text-2))]">
              <AlertTriangle size={13} className="mt-0.5 shrink-0 text-[hsl(var(--color-text-3))]" />
              <p className="min-w-0">{t("hidden.extractNotice")}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
