import React from "react";
import { useLumarkStore } from "../../lib/store";
import { Select } from "../ui/Select";
import { Switch } from "../ui/Switch";
import { Badge } from "../ui/Badge";
import { Textarea } from "../ui/Textarea";
import type { InvisibleWatermarkMode } from "../../lib/types";
import { AlertTriangle, Shield } from "lucide-react";

const MODE_OPTIONS = [
  { value: "embed", label: "Embed" },
  { value: "extract", label: "Extract" },
];

export const InvisibleWatermarkPanel: React.FC = () => {
  const config = useLumarkStore((s) => s.invisibleConfig);
  const setConfig = useLumarkStore((s) => s.setInvisibleConfig);
  const exportFormat = useLumarkStore((s) => s.exportConfig.format);

  const isPngFormat = exportFormat === "png";

  return (
    <div className="flex min-w-0 flex-col gap-3 p-3.5 min-[1440px]:gap-4 min-[1440px]:p-4">
      <div className="section-card flex min-w-0 items-start gap-3 p-3.5 min-[1440px]:p-4">
        <Shield
          size={17}
          className="mt-0.5 shrink-0 text-[hsl(var(--color-warning))]"
        />
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <p className="panel-heading">Invisible watermark</p>
            <Badge variant="experimental">Beta</Badge>
          </div>
          <p className="meta-text">
            Experimental configuration only. `hiddenMarkText` stays separate
            from the visible watermark and is not embedded yet.
          </p>
        </div>
      </div>

      <div className="section-card flex min-w-0 flex-col gap-3.5 p-3.5 min-[1440px]:gap-4 min-[1440px]:p-4">
        <div>
          <p className="panel-heading">Mode</p>
          <p className="meta-text mt-1">Prepare the workflow without enabling real processing.</p>
        </div>
        <Switch
          label="Enable Hidden Watermark"
          description="Configuration only in Milestone A. Real processing is not enabled."
          checked={config.enabled}
          onChange={(checked) => setConfig({ enabled: checked })}
        />

        <Select
          label="Mode"
          value={config.mode}
          options={MODE_OPTIONS}
          disabled={!config.enabled}
          onChange={(value) =>
            setConfig({ mode: value as InvisibleWatermarkMode })
          }
        />

        <Textarea
          label="Hidden Text"
          placeholder="Text to embed invisibly..."
          value={config.hiddenMarkText}
          disabled={!config.enabled || config.mode === "extract"}
          onChange={(e) => setConfig({ hiddenMarkText: e.target.value })}
          description="Independent from the visible watermark text."
        />
      </div>

      {config.enabled && (
        <>
          {/* PNG-only enforcement */}
          {config.mode === "embed" && !isPngFormat && (
            <div className="section-card flex min-w-0 items-start gap-2.5 bg-[hsl(var(--color-warning-subtle)/0.5)] p-3.5 min-[1440px]:p-4">
              <AlertTriangle
                size={16}
                className="text-[hsl(var(--color-warning))] shrink-0 mt-0.5"
              />
              <div className="flex min-w-0 flex-col gap-1">
                <p className="text-sm font-semibold text-[hsl(var(--color-warning))]">
                  Output will be forced to PNG
                </p>
                <p className="break-words text-[11px] text-[hsl(var(--color-text-secondary))]">
                  Hidden watermark uses LSB steganography which requires
                  lossless compression. Your selected format ({exportFormat.toUpperCase()})
                  will be overridden to PNG during export.
                </p>
              </div>
            </div>
          )}

          {config.mode === "extract" && (
            <div className="section-card flex min-w-0 items-start gap-2.5 bg-[hsl(var(--color-warning-subtle)/0.5)] p-3.5 min-[1440px]:p-4">
              <AlertTriangle
                size={16}
                className="text-[hsl(var(--color-warning))] shrink-0 mt-0.5"
              />
              <div className="flex min-w-0 flex-col gap-1">
                <p className="text-sm font-semibold text-[hsl(var(--color-warning))]">
                  Extraction is not implemented in Milestone A
                </p>
                <p className="text-[11px] text-[hsl(var(--color-text-secondary))]">
                  This panel exposes the intended workflow only. Real embed and
                  extract commands are planned for Milestone C.
                </p>
              </div>
            </div>
          )}

          {/* Limitations warning */}
          <div className="section-card flex min-w-0 items-start gap-2.5 p-3.5 min-[1440px]:p-4">
            <Shield
              size={16}
              className="text-[hsl(var(--color-text-tertiary))] shrink-0 mt-0.5"
            />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-sm font-semibold text-[hsl(var(--color-text-secondary))]">
                Experimental Limitations
              </p>
              <ul className="mt-1 space-y-1 text-xs leading-relaxed text-[hsl(var(--color-text-secondary))]">
                <li>PNG output only (lossy formats destroy hidden data)</li>
                <li>Not guaranteed to survive heavy compression</li>
                <li>Will not survive resizing, cropping, or screenshots</li>
                <li>Will not survive AI regeneration or re-encoding</li>
                <li>LSB capacity depends on image resolution (RGB, 3 bits/pixel)</li>
              </ul>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
