import React, { useCallback } from "react";
import { useLumarkStore } from "../../lib/store";
import { openFolderDialog } from "../../lib/tauri";
import { Select } from "../ui/Select";
import { Slider } from "../ui/Slider";
import { Input } from "../ui/Input";
import { Switch } from "../ui/Switch";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { FolderOpen } from "lucide-react";
import type { OutputFormat, FilenameRule } from "../../lib/types";

const FORMAT_OPTIONS = [
  { value: "png", label: "PNG (Lossless)" },
  { value: "jpg", label: "JPG (Lossy)" },
  { value: "webp", label: "WebP (Lossless only in v0.1)" },
];

const FILENAME_OPTIONS = [
  { value: "original_lumark", label: "{original}_lumark" },
  { value: "original_date", label: "{original}_{date}" },
  { value: "prefix_original", label: "{prefix}_{original}" },
  { value: "original_suffix", label: "{original}_{suffix}" },
];

export const ExportPanel: React.FC = () => {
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
    <div className="flex flex-col gap-5 p-4">
      {/* Header */}
      <div className="flex items-center gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--color-text-secondary))]">
          Export Settings
        </h3>
        <Badge>Preview Only</Badge>
      </div>

      {/* Output folder */}
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-[hsl(var(--color-text-secondary))]">
          Output Folder
        </label>
        <div className="flex items-center gap-2">
          <div className="flex-1 h-8 flex items-center px-2 rounded-[var(--radius-md)] border border-[hsl(var(--color-border))] bg-[hsl(var(--color-surface))] text-xs text-[hsl(var(--color-text))] truncate">
            {config.outputDir || (
              <span className="text-[hsl(var(--color-text-tertiary))]">
                Not selected
              </span>
            )}
          </div>
          <Button variant="secondary" size="sm" onClick={handlePickFolder}>
            <FolderOpen size={14} />
          </Button>
        </div>
      </div>

      {/* Format */}
      <div>
        <Select
          label="Format"
          value={config.format}
          options={FORMAT_OPTIONS}
          onChange={(v) => setConfig({ format: v as OutputFormat })}
        />
        {invisibleEnabled && config.format !== "png" && (
          <p className="mt-1 text-[10px] text-[hsl(var(--color-warning))]">
            Hidden watermark enabled - output will be forced to PNG.
          </p>
        )}
      </div>

      {/* Quality */}
      <div>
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

      {/* EXIF — Coming Soon */}
      <div>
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
