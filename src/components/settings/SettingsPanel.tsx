import React from "react";
import { useLumarkStore } from "../../lib/store";
import { Select } from "../ui/Select";
import { Switch } from "../ui/Switch";
import { Badge } from "../ui/Badge";
import type { OutputFormat, ThemeMode } from "../../lib/types";
import { FileImage, FlaskConical, Info, Monitor, Shield } from "lucide-react";

const THEME_OPTIONS = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const FORMAT_OPTIONS = [
  { value: "png", label: "PNG (Lossless)" },
  { value: "jpg", label: "JPG (Lossy)" },
  { value: "webp", label: "WebP (Lossless only)" },
];

export const SettingsPanel: React.FC = () => {
  const settings = useLumarkStore((s) => s.settings);
  const setTheme = useLumarkStore((s) => s.setTheme);
  const setSettings = useLumarkStore((s) => s.setSettings);
  const setExportConfig = useLumarkStore((s) => s.setExportConfig);

  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col gap-4 p-5 min-[1440px]:gap-5 min-[1440px]:p-6">
      {/* Header */}
      <div>
        <p className="section-label">Lumark</p>
        <h2 className="mt-1 text-[26px] font-semibold tracking-tight text-[hsl(var(--color-text))]">
          Settings
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-6 text-[hsl(var(--color-text-secondary))]">
          Keep Lumark quiet, local, and predictable for repeated desktop work.
        </p>
      </div>

      {/* Appearance */}
      <div className="section-card p-4">
        <div className="grid grid-cols-1 items-start gap-3 min-[760px]:grid-cols-[minmax(0,1fr)_180px] min-[760px]:gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] bg-[hsl(var(--color-brand-subtle))] text-[hsl(var(--color-brand))]">
              <Monitor size={16} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[hsl(var(--color-text))]">
                Appearance
              </h3>
              <p className="caption mt-1">
                Match the desktop or choose a fixed Lumark theme.
              </p>
            </div>
          </div>
          <Select
            value={settings.theme}
            options={THEME_OPTIONS}
            onChange={(v) => setTheme(v as ThemeMode)}
            className="min-w-0"
          />
        </div>
      </div>

      {/* Defaults */}
      <div className="section-card p-4">
        <div className="grid grid-cols-1 items-start gap-3 min-[760px]:grid-cols-[minmax(0,1fr)_220px] min-[760px]:gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] bg-[hsl(var(--color-surface-muted))] text-[hsl(var(--color-text-secondary))]">
              <FileImage size={16} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[hsl(var(--color-text))]">
                Default Output Format
              </h3>
              <p className="caption mt-1">
                Used by the export panel. WebP remains lossless-only.
              </p>
            </div>
          </div>
          <Select
            value={settings.defaultFormat}
            options={FORMAT_OPTIONS}
            onChange={(value) => {
              const format = value as OutputFormat;
              setSettings({ defaultFormat: format });
              setExportConfig({ format });
            }}
            className="min-w-0"
          />
        </div>
      </div>

      {/* Privacy */}
      <div className="section-card overflow-hidden">
        <div className="flex items-start gap-4 border-b border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-success-subtle)/0.42)] p-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] bg-[hsl(var(--color-success-subtle))] text-[hsl(var(--color-success))]">
            <Shield size={18} />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <p className="min-w-0 text-sm font-semibold text-[hsl(var(--color-text))]">
                Local-first. Privacy-first.
              </p>
              <Badge variant="success">Local-only</Badge>
            </div>
            <p className="break-words text-xs leading-relaxed text-[hsl(var(--color-text-secondary))]">
              Lumark processes all images entirely on your device.
              No images are ever uploaded, no data leaves your machine,
              and no cloud services are used. Your images stay yours.
            </p>
            <div className="flex items-center gap-1.5 mt-1">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span className="text-[10px] text-emerald-600 font-medium">
                All processing is local
              </span>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-0 divide-y divide-[hsl(var(--color-border-subtle))] min-[700px]:grid-cols-3 min-[700px]:divide-x min-[700px]:divide-y-0">
          {["No login", "No cloud upload", "Paths + metadata only"].map((item) => (
            <div key={item} className="min-w-0 p-3 text-center text-xs font-semibold text-[hsl(var(--color-text-secondary))]">
              {item}
            </div>
          ))}
        </div>
      </div>

      {/* Experimental */}
      <div className="section-card p-4">
        <div className="mb-4 flex items-start gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] bg-[hsl(var(--color-warning-subtle))] text-[hsl(var(--color-warning))]">
            <FlaskConical size={16} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[hsl(var(--color-text))]">
              Experimental Features
            </h3>
            <p className="caption mt-1">
              Shown early, but not enabled until implementation is real.
            </p>
          </div>
        </div>
        <Switch
          label="Invisible Watermark Processing"
          description="Real embed/extract commands are planned for Milestone C"
          checked={false}
          disabled={true}
          onChange={() => {}}
        />
      </div>

      {/* About */}
      <div className="section-card-muted flex min-w-0 items-center justify-between gap-4 p-4">
        <div className="flex min-w-0 items-center gap-3">
          <Info size={16} className="text-[hsl(var(--color-text-tertiary))]" />
          <div className="min-w-0 text-xs text-[hsl(var(--color-text-tertiary))]">
            <p className="font-semibold text-[hsl(var(--color-text-secondary))]">
              Lumark v0.1.0
            </p>
            <p className="truncate">Light & Mark - built with Tauri v2, React, and Rust</p>
          </div>
        </div>
        <Badge>UI V2</Badge>
      </div>
    </div>
  );
};
