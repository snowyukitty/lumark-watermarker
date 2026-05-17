import React, { useCallback } from "react";
import { useLumarkStore } from "../../lib/store";
import { openFolderDialog } from "../../lib/tauri";
import { Select } from "../ui/Select";
import { Slider } from "../ui/Slider";
import { Input } from "../ui/Input";
import { Switch } from "../ui/Switch";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { FileImage, FolderOpen, LockKeyhole } from "lucide-react";
import type { OutputFormat, FilenameRule } from "../../lib/types";

const FORMAT_OPTIONS = [
  { value: "png", label: "PNG", description: "Lossless" },
  { value: "jpg", label: "JPG", description: "Quality based" },
  { value: "webp", label: "WebP", description: "Lossless only" },
];

const FILENAME_OPTIONS = [
  { value: "original_lumark", label: "{original}_lumark" },
  { value: "original_date", label: "{original}_{date}" },
  { value: "prefix_original", label: "{prefix}_{original}" },
  { value: "original_suffix", label: "{original}_{suffix}" },
];

interface ExportPanelProps {
  showIntro?: boolean;
}

export const ExportPanel: React.FC<ExportPanelProps> = ({ showIntro = true }) => {
  const config = useLumarkStore((s) => s.exportConfig);
  const setConfig = useLumarkStore((s) => s.setExportConfig);
  const invisibleEnabled = useLumarkStore((s) => s.invisibleConfig.enabled);

  const isQualityDisabled =
    config.format === "png" || config.format === "webp";

  const handlePickFolder = useCallback(async () => {
    try {
      const dir = await openFolderDialog();
      if (dir) {
        setConfig({ outputDir: dir });
      }
    } catch (err) {
      console.error("Failed to pick folder:", err);
    }
  }, [setConfig]);

  return (
    <div className="flex min-w-0 flex-col gap-3 p-3.5 min-[1440px]:gap-4 min-[1440px]:p-4">
      {showIntro && (
        <div className="section-card flex min-w-0 items-start gap-3 p-3.5 min-[1440px]:p-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] bg-[hsl(var(--color-brand-subtle))] text-[hsl(var(--color-brand))]">
            <LockKeyhole size={16} />
          </div>
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <p className="panel-heading">Export engine pending</p>
              <Badge>Milestone B</Badge>
            </div>
            <p className="text-sm font-semibold leading-snug text-[hsl(var(--color-text))]">
              Real export is intentionally disabled
            </p>
            <p className="caption mt-1 break-words">
              Configure the future export flow without claiming processing works.
            </p>
          </div>
        </div>
      )}

      {/* Output folder */}
      <div className="section-card flex min-w-0 flex-col gap-2 p-3.5 min-[1440px]:p-4">
        <label className="field-label">
          Output Folder
        </label>
        <div className="flex min-w-0 items-center gap-2">
          <div className="field-base flex h-9 flex-1 items-center rounded-[var(--radius-md)] px-3 text-xs text-[hsl(var(--color-text))]">
            <span className="truncate">
              {config.outputDir || "Not selected"}
            </span>
          </div>
          <Button variant="secondary" size="sm" onClick={handlePickFolder}>
            <FolderOpen size={14} />
          </Button>
        </div>
      </div>

      {/* Format */}
      <div className="section-card flex min-w-0 flex-col gap-2 p-3.5 min-[1440px]:p-4">
        <label className="field-label">
          Format
        </label>
        <div className="grid grid-cols-3 gap-2">
          {FORMAT_OPTIONS.map((option) => {
            const active = config.format === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setConfig({ format: option.value as OutputFormat })}
                className={[
                  "min-w-0 rounded-[var(--radius-md)] border p-2 text-left transition-all duration-[var(--transition-fast)]",
                  active
                    ? "border-[hsl(var(--color-brand)/0.24)] bg-[hsl(var(--color-brand-subtle)/0.72)] shadow-[var(--shadow-sm)]"
                    : "border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-surface-muted)/0.55)] hover:border-[hsl(var(--color-border-hover))]",
                ].join(" ")}
              >
                <FileImage
                  size={14}
                  className={
                    active
                      ? "text-[hsl(var(--color-brand))]"
                      : "text-[hsl(var(--color-text-tertiary))]"
                  }
                />
                <p className="mt-1.5 truncate text-xs font-semibold text-[hsl(var(--color-text))]">
                  {option.label}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-[hsl(var(--color-text-tertiary))]">
                  {option.description}
                </p>
              </button>
            );
          })}
        </div>
        {invisibleEnabled && config.format !== "png" && (
          <p className="mt-1 text-[10px] text-[hsl(var(--color-warning))]">
            Hidden watermark enabled - output will be forced to PNG.
          </p>
        )}
      </div>

      {/* Quality */}
      <div className="section-card min-w-0 p-3.5 min-[1440px]:p-4">
        <Slider
          label="Quality"
          value={config.quality}
          min={1}
          max={100}
          unit="%"
          disabled={isQualityDisabled}
          onChange={(v) => setConfig({ quality: v })}
        />
        {config.format === "webp" && (
          <p className="mt-1 text-[10px] text-[hsl(var(--color-text-tertiary))]">
            WebP is lossless-only in v0.1. Quality slider disabled.
          </p>
        )}
        {config.format === "png" && (
          <p className="mt-1 text-[10px] text-[hsl(var(--color-text-tertiary))]">
            PNG is always lossless. Quality slider disabled.
          </p>
        )}
      </div>

      {/* Filename rule */}
      <div className="section-card flex min-w-0 flex-col gap-3 p-3.5 min-[1440px]:p-4">
        <Select
          label="Filename Rule"
          value={config.filenameRule}
          options={FILENAME_OPTIONS}
          onChange={(v) => setConfig({ filenameRule: v as FilenameRule })}
        />

        {/* Custom prefix/suffix */}
        {(config.filenameRule === "prefix_original" ||
          config.filenameRule === "original_suffix") && (
          <Input
            label={
              config.filenameRule === "prefix_original" ? "Prefix" : "Suffix"
            }
            value={config.filenameCustom}
            onChange={(e) => setConfig({ filenameCustom: e.target.value })}
            placeholder="lumark"
          />
        )}
      </div>

      {/* EXIF — Coming Soon */}
      <div className="section-card min-w-0 p-3.5 min-[1440px]:p-4">
        <Switch
          label="Preserve EXIF Data"
          description="Retain original metadata in exported images"
          checked={false}
          disabled={true}
          onChange={() => {}}
        />
        <div className="mt-1 ml-0">
          <Badge>Coming Soon</Badge>
        </div>
      </div>
    </div>
  );
};
