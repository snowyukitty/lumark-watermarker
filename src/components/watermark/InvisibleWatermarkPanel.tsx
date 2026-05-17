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
    <div className="flex flex-col gap-4 p-4">
      {/* Header with experimental badge */}
      <div className="flex items-center gap-2">
        <h3 className="section-label">
          Hidden Watermark
        </h3>
        <Badge variant="experimental">Beta</Badge>
        <Badge variant="experimental">Experimental</Badge>
      </div>

      <div className="panel-card flex flex-col gap-4 p-3">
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

      <div className="panel-card flex items-start gap-2.5 p-3">
        <Shield
          size={16}
          className="text-[hsl(var(--color-text-tertiary))] shrink-0 mt-0.5"
        />
        <p className="text-[11px] text-[hsl(var(--color-text-tertiary))] leading-relaxed">
          Invisible watermarking is experimental and configuration-only in
          Milestone A. Real embed/extract processing is not enabled yet.
        </p>
      </div>

      {config.enabled && (
        <>
          {/* PNG-only enforcement */}
          {config.mode === "embed" && !isPngFormat && (
            <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[hsl(var(--color-warning)/0.2)] bg-[hsl(var(--color-warning-subtle)/0.82)] p-3">
              <AlertTriangle
                size={16}
                className="text-[hsl(var(--color-warning))] shrink-0 mt-0.5"
              />
              <div className="flex flex-col gap-1">
                <p className="text-xs font-medium text-[hsl(var(--color-warning))]">
                  Output will be forced to PNG
                </p>
                <p className="text-[11px] text-[hsl(var(--color-text-secondary))]">
                  Hidden watermark uses LSB steganography which requires
                  lossless compression. Your selected format ({exportFormat.toUpperCase()})
                  will be overridden to PNG during export.
                </p>
              </div>
            </div>
          )}

          {config.mode === "extract" && (
            <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[hsl(var(--color-warning)/0.2)] bg-[hsl(var(--color-warning-subtle)/0.82)] p-3">
              <AlertTriangle
                size={16}
                className="text-[hsl(var(--color-warning))] shrink-0 mt-0.5"
              />
              <div className="flex flex-col gap-1">
                <p className="text-xs font-medium text-[hsl(var(--color-warning))]">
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
          <div className="panel-card flex items-start gap-2.5 p-3">
            <Shield
              size={16}
              className="text-[hsl(var(--color-text-tertiary))] shrink-0 mt-0.5"
            />
            <div className="flex flex-col gap-1">
              <p className="text-xs font-medium text-[hsl(var(--color-text-secondary))]">
                Experimental Limitations
              </p>
              <ul className="text-[11px] text-[hsl(var(--color-text-tertiary))] space-y-0.5 list-disc list-inside">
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
