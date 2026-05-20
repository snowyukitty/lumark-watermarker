import React from "react";
import { useLumarkStore } from "../../lib/store";
import { Select } from "../ui/Select";
import { Switch } from "../ui/Switch";
import { useT } from "../../lib/i18n";
import { cn } from "../../lib/utils";
import type { OutputFormat, ThemeMode, LanguageCode } from "../../lib/types";
import { Sun, Moon, Monitor } from "lucide-react";

/**
 * Modifier glyph for keyboard shortcuts. Mirrors the platform check
 * in `useAppShortcuts.ts::hasPrimaryModifier` so the displayed key
 * matches the key the handler actually listens to.
 */
const PRIMARY_MOD = (() => {
  if (typeof navigator === "undefined") return "Ctrl";
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform ?? "") ? "⌘" : "Ctrl";
})();

const SHORTCUTS: { keys: string[]; labelKey: string }[] = [
  { keys: [PRIMARY_MOD, "O"], labelKey: "settings.shortcutOpen" },
  { keys: [PRIMARY_MOD, "E"], labelKey: "settings.shortcutExport" },
  { keys: [PRIMARY_MOD, "1"], labelKey: "settings.shortcutWorkspace" },
  { keys: [PRIMARY_MOD, "2"], labelKey: "settings.shortcutPresets" },
  { keys: [PRIMARY_MOD, "3"], labelKey: "settings.shortcutOutput" },
  { keys: [PRIMARY_MOD, "4"], labelKey: "settings.shortcutSettings" },
];

export const SettingsPanel: React.FC = () => {
  const settings = useLumarkStore((s) => s.settings);
  const setTheme = useLumarkStore((s) => s.setTheme);
  const setLanguage = useLumarkStore((s) => s.setLanguage);
  const setSettings = useLumarkStore((s) => s.setSettings);
  const setExportConfig = useLumarkStore((s) => s.setExportConfig);
  const resetPreferences = useLumarkStore((s) => s.resetPreferences);
  const t = useT();

  const THEME_OPTIONS: {
    value: ThemeMode;
    label: string;
    icon: React.ReactNode;
  }[] = [
    {
      value: "system",
      label: t("settings.themeSystem"),
      icon: <Monitor size={13} strokeWidth={1.8} />,
    },
    {
      value: "light",
      label: t("settings.themeLight"),
      icon: <Sun size={13} strokeWidth={1.8} />,
    },
    {
      value: "dark",
      label: t("settings.themeDark"),
      icon: <Moon size={13} strokeWidth={1.8} />,
    },
  ];

  const LANGUAGE_OPTIONS: { value: LanguageCode; label: string }[] = [
    { value: "en", label: t("settings.langEn") },
    { value: "ja", label: t("settings.langJa") },
    { value: "zh-TW", label: t("settings.langZhTw") },
    { value: "zh-CN", label: t("settings.langZhCn") },
  ];

  const FORMAT_OPTIONS = [
    { value: "png", label: "PNG · " + t("output.formatPngNote") },
    { value: "jpg", label: "JPG · " + t("output.formatJpgNote") },
    { value: "webp", label: "WebP · " + t("output.formatWebpNote") },
  ];

  return (
    <div className="page-inner">
      {/* Header */}
      <header className="flex flex-col gap-3">
        <span className="t-kicker">{t("settings.kicker")}</span>
        <h1 className="t-display">{t("settings.title")}</h1>
        <p className="t-body max-w-[520px] text-[13.5px] leading-[1.65]">
          {t("settings.body")}
        </p>
      </header>

      {/* Preferences stack */}
      <div className="pg-stack mt-10 border-t border-[hsl(var(--color-hairline-soft))]">
        {/* Appearance */}
        <div className="pg-row">
          <div className="min-w-0 max-w-[240px]">
            <h2 className="t-h2">{t("settings.appearance")}</h2>
            <p className="t-meta mt-1 text-[12px]">
              {t("settings.appearanceHint")}
            </p>
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-end">
            <div className="inline-flex gap-0.5 rounded-[var(--r-3)] border border-[hsl(var(--color-hairline))] bg-[hsl(var(--color-surface-2))] p-1">
              {THEME_OPTIONS.map((option) => {
                const active = settings.theme === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setTheme(option.value)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-[var(--r-2)] px-3 py-1.5 text-[12px] font-medium transition-all",
                      active
                        ? "bg-[hsl(var(--color-surface))] text-[hsl(var(--color-text))] shadow-[var(--depth-1)] ring-1 ring-[hsl(var(--color-hairline))]"
                        : "text-[hsl(var(--color-text-3))] hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text-2))]"
                    )}
                  >
                    {option.icon}
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Language */}
        <div className="pg-row">
          <div className="min-w-0 max-w-[240px]">
            <h2 className="t-h2">{t("settings.language")}</h2>
            <p className="t-meta mt-1 text-[12px]">
              {t("settings.languageHint")}
            </p>
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-end">
            <div className="inline-flex gap-0.5 rounded-[var(--r-3)] border border-[hsl(var(--color-hairline))] bg-[hsl(var(--color-surface-2))] p-1">
              {LANGUAGE_OPTIONS.map((option) => {
                const active = settings.language === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setLanguage(option.value)}
                    className={cn(
                      "flex items-center rounded-[var(--r-2)] px-3.5 py-1.5 text-[12px] font-medium transition-all",
                      active
                        ? "bg-[hsl(var(--color-surface))] text-[hsl(var(--color-text))] shadow-[var(--depth-1)] ring-1 ring-[hsl(var(--color-hairline))]"
                        : "text-[hsl(var(--color-text-3))] hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text-2))]"
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Default format */}
        <div className="pg-row">
          <div className="min-w-0 max-w-[240px]">
            <h2 className="t-h2">{t("settings.defaultFormat")}</h2>
            <p className="t-meta mt-1 text-[12px]">
              {t("settings.defaultFormatHint")}
            </p>
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-end">
            <div className="w-[220px]">
              <Select
                value={settings.defaultFormat}
                options={FORMAT_OPTIONS}
                onChange={(value) => {
                  const format = value as OutputFormat;
                  setSettings({ defaultFormat: format });
                  setExportConfig({ format });
                }}
              />
            </div>
          </div>
        </div>

        {/* Privacy */}
        <div className="pg-row">
          <div className="min-w-0 max-w-[240px]">
            <h2 className="t-h2">{t("settings.localFirst")}</h2>
            <p className="t-meta mt-1 text-[12px]">
              {t("settings.localFirstHint")}
            </p>
          </div>
          <ul className="flex min-w-0 flex-1 flex-col gap-2 text-[12.5px] text-[hsl(var(--color-text-2))]">
            {[
              t("settings.fact1"),
              t("settings.fact2"),
              t("settings.fact3"),
            ].map((fact) => (
              <li key={fact} className="flex items-start gap-2">
                <span className="pip-trust-dot mt-1.5 shrink-0" />
                <span>{fact}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Experimental */}
        <div className="pg-row">
          <div className="min-w-0 max-w-[240px]">
            <h2 className="t-h2">{t("settings.experimental")}</h2>
            <p className="t-meta mt-1 text-[12px]">
              {t("settings.experimentalHint")}
            </p>
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-end">
            <div className="w-full max-w-[280px]">
              <Switch
                label={t("settings.invisibleLabel")}
                description={t("settings.invisibleHint")}
                checked={false}
                disabled
                onChange={() => {}}
              />
            </div>
          </div>
        </div>

        {/* Keyboard shortcuts — documentation only, no input */}
        <div className="pg-row">
          <div className="min-w-0 max-w-[240px]">
            <h2 className="t-h2">{t("settings.shortcuts")}</h2>
            <p className="t-meta mt-1 text-[12px]">
              {t("settings.shortcutsHint")}
            </p>
          </div>
          <dl className="flex min-w-0 flex-1 flex-col gap-1.5">
            {SHORTCUTS.map((s) => (
              <div
                key={s.labelKey}
                className="flex items-center justify-between gap-3 text-[12.5px]"
              >
                <dt className="min-w-0 truncate text-[hsl(var(--color-text-2))]">
                  {t(s.labelKey)}
                </dt>
                <dd className="flex shrink-0 items-center gap-1 text-[hsl(var(--color-text-3))]">
                  {s.keys.map((k, i) => (
                    <React.Fragment key={i}>
                      {i > 0 && (
                        <span className="text-[hsl(var(--color-text-4))]">
                          +
                        </span>
                      )}
                      <kbd className="t-mono inline-flex h-5 min-w-[20px] items-center justify-center rounded-[var(--r-2)] border border-[hsl(var(--color-hairline))] bg-[hsl(var(--color-surface-2))] px-1.5 text-[10.5px] font-medium text-[hsl(var(--color-text))]">
                        {k}
                      </kbd>
                    </React.Fragment>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Reset preferences */}
        <div className="pg-row">
          <div className="min-w-0 max-w-[240px]">
            <h2 className="t-h2">{t("settings.reset")}</h2>
            <p className="t-meta mt-1 text-[12px]">
              {t("settings.resetHint")}
            </p>
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-end">
            <button
              type="button"
              onClick={() => {
                if (
                  typeof window !== "undefined" &&
                  window.confirm(t("settings.resetConfirm"))
                ) {
                  resetPreferences();
                }
              }}
              className="rounded-[var(--r-3)] border border-[hsl(var(--color-hairline))] bg-[hsl(var(--color-surface))] px-3.5 py-1.5 text-[12px] font-medium text-[hsl(var(--color-text-2))] transition-colors hover:border-[hsl(var(--color-danger)/0.4)] hover:bg-[hsl(var(--color-danger-tint))] hover:text-[hsl(var(--color-danger))]"
            >
              {t("settings.resetAction")}
            </button>
          </div>
        </div>
      </div>

      {/* Footer about — small, quiet */}
      <footer className="mt-10 flex items-center justify-between gap-3 text-[11.5px] text-[hsl(var(--color-text-3))]">
        <div className="flex items-center gap-2.5">
          <div
            className="brand-mark"
            style={{ width: 20, height: 20, fontSize: 10, borderRadius: 6 }}
          >
            L
          </div>
          <span className="font-medium text-[hsl(var(--color-text-2))]">
            Lumark v0.1.0
          </span>
          <span className="text-[hsl(var(--color-text-4))]">·</span>
          <span>{t("settings.aboutTagline")}</span>
          <span className="text-[hsl(var(--color-text-4))]">·</span>
          <span>{t("settings.aboutBy", { author: "snowy_smile" })}</span>
        </div>
        <span className="text-[hsl(var(--color-text-4))]">
          Tauri v2 · React · Rust
        </span>
      </footer>
    </div>
  );
};
