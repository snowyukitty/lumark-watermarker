import React from "react";
import { useLumarkStore } from "../../lib/store";
import { Select } from "../ui/Select";
import { Switch } from "../ui/Switch";
import type { OutputFormat, ThemeMode } from "../../lib/types";
import { Shield } from "lucide-react";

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
    <div className="flex flex-col gap-6 p-5">
      {/* Header */}
      <h2 className="text-base font-semibold text-[hsl(var(--color-text))]">
        Settings
      </h2>

      {/* Appearance */}
      <div className="flex flex-col gap-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--color-text-secondary))]">
          Appearance
        </h3>
        <Select
          label="Theme"
          value={settings.theme}
          options={THEME_OPTIONS}
          onChange={(v) => setTheme(v as ThemeMode)}
        />
      </div>

      {/* Defaults */}
      <div className="flex flex-col gap-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--color-text-secondary))]">
          Defaults
        </h3>
        <Select
          label="Default Output Format"
          value={settings.defaultFormat}
          options={FORMAT_OPTIONS}
          onChange={(value) => {
            const format = value as OutputFormat;
            setSettings({ defaultFormat: format });
            setExportConfig({ format });
          }}
        />
      </div>

      {/* Privacy */}
      <div className="flex flex-col gap-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--color-text-secondary))]">
          Privacy
        </h3>
        <div className="flex items-start gap-3 p-4 rounded-[var(--radius-lg)] bg-gradient-to-br from-emerald-500/5 to-green-500/5 border border-emerald-500/10">
          <Shield
            size={20}
            className="text-emerald-500 shrink-0 mt-0.5"
          />
          <div className="flex flex-col gap-1.5">
            <p className="text-sm font-medium text-[hsl(var(--color-text))]">
              Local-first. Privacy-first.
            </p>
            <p className="text-xs text-[hsl(var(--color-text-secondary))] leading-relaxed">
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
      </div>

      {/* Experimental */}
      <div className="flex flex-col gap-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--color-text-secondary))]">
          Experimental Features
        </h3>
        <Switch
          label="Invisible Watermark Processing"
          description="Real embed/extract commands are planned for Milestone C"
          checked={false}
          disabled={true}
          onChange={() => {}}
        />
      </div>

      {/* About */}
      <div className="flex flex-col gap-2 pt-2 border-t border-[hsl(var(--color-border))]">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--color-text-secondary))]">
          About
        </h3>
        <div className="text-xs text-[hsl(var(--color-text-tertiary))] space-y-1">
          <p>
            <span className="font-medium text-[hsl(var(--color-text-secondary))]">
              Lumark
            </span>{" "}
            v0.1.0
          </p>
          <p>Light & Mark — 光影中的標記</p>
          <p>Built with Tauri v2, React, and Rust</p>
        </div>
      </div>
    </div>
  );
};
