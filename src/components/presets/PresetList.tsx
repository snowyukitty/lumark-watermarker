import React, { useCallback, useMemo, useState } from "react";
import { useLumarkStore } from "../../lib/store";
import { builtInPresets, presetStyle } from "../../lib/presets";
import { replaceTokens, TOKEN_FIELDS, tokensIn } from "../../lib/tokens";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { useT } from "../../lib/i18n";
import { cn } from "../../lib/utils";
import type { WatermarkPreset, TokenField } from "../../lib/types";
import { PresetSample } from "./PresetSample";
import { Check, ChevronDown, Plus, Trash2 } from "lucide-react";

export const PresetList: React.FC = () => {
  const customPresets = useLumarkStore((s) => s.customPresets);
  const language = useLumarkStore((s) => s.settings.language);
  const presets = useMemo(
    () => [...builtInPresets(language), ...customPresets],
    [language, customPresets]
  );
  const tokenValues = useLumarkStore((s) => s.tokenValues);
  const setTokenValues = useLumarkStore((s) => s.setTokenValues);
  const visibleConfig = useLumarkStore((s) => s.visibleConfig);
  const invisibleConfig = useLumarkStore((s) => s.invisibleConfig);
  const setVisibleConfig = useLumarkStore((s) => s.setVisibleConfig);
  const setInvisibleConfig = useLumarkStore((s) => s.setInvisibleConfig);
  const addCustomPreset = useLumarkStore((s) => s.addCustomPreset);
  const removeCustomPreset = useLumarkStore((s) => s.removeCustomPreset);
  const setSidebarPanel = useLumarkStore((s) => s.setSidebarPanel);
  const pushToast = useLumarkStore((s) => s.pushToast);
  const t = useT();

  const [appliedPreset, setAppliedPreset] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [savePresetName, setSavePresetName] = useState("");

  const grouped = useMemo(() => {
    const groups: Record<string, WatermarkPreset[]> = {};
    for (const preset of presets) {
      if (!groups[preset.category]) groups[preset.category] = [];
      groups[preset.category].push(preset);
    }
    return groups;
  }, [presets]);

  /** What the user typed, with an example word where nothing is yet. */
  const sampleValues = useMemo(() => {
    const filled = { ...tokenValues };
    for (const field of TOKEN_FIELDS)
      if (!filled[field].trim()) filled[field] = t(`token.${field}.example`);
    return filled;
  }, [tokenValues, t]);

  /** Token values the visible text of a preset still needs. */
  const missingTokens = (preset: WatermarkPreset): TokenField[] =>
    tokensIn(preset.visibleTemplate).filter((field) => !tokenValues[field].trim());

  const handleApply = useCallback(
    (preset: WatermarkPreset) => {
      // Take over the complete style, so nothing of the previous one
      // (repeat, outline, automatic ink) stays behind.
      setVisibleConfig({
        ...presetStyle(preset),
        visibleMarkText: replaceTokens(preset.visibleTemplate, tokenValues),
      });
      setInvisibleConfig({
        hiddenMarkText: replaceTokens(preset.hiddenTemplate, tokenValues, ""),
      });

      setAppliedPreset(preset.id);
      setTimeout(() => setAppliedPreset(null), 1800);
      // Brief delay so the user sees the "Applied" pill flash, then
      // jump to the Workspace so they can see the watermark land on
      // their image rather than guessing the action took effect.
      setTimeout(() => setSidebarPanel("workspace"), 420);
    },
    [tokenValues, setVisibleConfig, setInvisibleConfig, setSidebarPanel]
  );

  return (
    <div className="page-inner-wide">
      <header className="flex flex-col gap-3">
        <span className="t-kicker">{t("presets.kicker")}</span>
        <h1 className="t-display">{t("presets.title")}</h1>
        <p className="t-body max-w-[540px] text-[13.5px] leading-[1.65]">
          {t("presets.body")}
        </p>
      </header>

      <section className="mt-8">
        <h2 className="t-h2 mb-3">{t("presets.howItWorksTitle")}</h2>
        <ol className="flex max-w-[600px] flex-col gap-2 text-[13px] leading-[1.6] text-[hsl(var(--color-text-2))]">
          {(["how1", "how2", "how3"] as const).map((key, idx) => (
            <li key={key} className="flex gap-3">
              <span className="t-num mt-[3px] shrink-0 text-[11px] text-[hsl(var(--color-text-4))]">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <span>{t(`presets.${key}`)}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-10">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="t-h2">{t("presets.tokenValues")}</h2>
          <span className="t-meta text-[11.5px]">{t("presets.tokenHint")}</span>
        </div>
        <p className="mb-4 max-w-[600px] text-[12.5px] leading-[1.6] text-[hsl(var(--color-text-3))]">
          {t("presets.tokensExplainer")}
        </p>
        <div className="grid grid-cols-2 gap-3 min-[760px]:grid-cols-3 min-[1280px]:grid-cols-5">
          {TOKEN_FIELDS.map((field) => (
            <Input
              key={field}
              id={`token-${field}`}
              label={t(`token.${field}`)}
              placeholder={t("token.eg", { example: t(`token.${field}.example`) })}
              value={tokenValues[field]}
              onChange={(e) => setTokenValues({ [field]: e.target.value })}
            />
          ))}
        </div>
      </section>

      <div className="mt-10 flex flex-col gap-8">
        {Object.entries(grouped).map(([category, categoryPresets]) => (
          <section key={category} className="flex flex-col">
            <div className="mb-1.5 flex items-baseline gap-2">
              <h3 className="t-h2">{t(`presets.cat.${category}`)}</h3>
              <span className="t-num text-[11.5px] text-[hsl(var(--color-text-4))]">
                {categoryPresets.length}
              </span>
            </div>
            <p className="mb-3 max-w-[600px] text-[12px] leading-[1.55] text-[hsl(var(--color-text-3))]">
              {t(`presets.cat.${category}Desc`)}
            </p>

            <ul className="pg-stack border-t border-[hsl(var(--color-hairline-soft))]">
              {categoryPresets.map((preset) => {
                const justApplied = appliedPreset === preset.id;
                const isExpanded = expandedId === preset.id;
                const missing = missingTokens(preset);
                const previewVisible = replaceTokens(
                  preset.visibleTemplate,
                  tokenValues
                );
                const previewHidden = replaceTokens(
                  preset.hiddenTemplate,
                  tokenValues,
                  ""
                );
                const firstLine =
                  previewVisible.split("\n")[0] || "—";

                return (
                  <li key={preset.id} className="group">
                    <div className="flex items-center justify-between gap-4 py-3.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(isExpanded ? null : preset.id)
                        }
                        aria-expanded={isExpanded}
                        className="flex min-w-0 flex-1 items-center gap-4 rounded-[var(--r-2)] text-left focus-visible:outline-none focus-visible:[box-shadow:var(--ring-focus)]"
                      >
                        <ChevronDown
                          size={13}
                          className={cn(
                            "shrink-0 text-[hsl(var(--color-text-4))] transition-transform duration-[var(--t-med)]",
                            isExpanded && "rotate-180"
                          )}
                        />
                        <span className="min-w-0 shrink-0 text-[13px] font-medium text-[hsl(var(--color-text))]">
                          {preset.name}
                        </span>
                        <span className="hidden min-w-0 flex-1 truncate text-[12.5px] text-[hsl(var(--color-text-3))] min-[860px]:inline">
                          {firstLine}
                        </span>
                      </button>

                      <PresetSample preset={preset} tokenValues={sampleValues} />

                      {!preset.isBuiltIn && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(t("presets.deleteConfirm", { name: preset.name })))
                              removeCustomPreset(preset.id);
                          }}
                          title={t("presets.delete")}
                          aria-label={`${t("presets.delete")}: ${preset.name}`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--r-2)] text-[hsl(var(--color-text-3))] transition-colors hover:bg-[hsl(var(--color-surface-2))] hover:text-[hsl(var(--color-danger))]"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}

                      {/* A preset that still needs words leads to the field
                          instead of stamping "{name}" on a picture. */}
                      <button
                        type="button"
                        onClick={() =>
                          missing.length > 0
                            ? document.getElementById(`token-${missing[0]}`)?.focus()
                            : handleApply(preset)
                        }
                        className={cn(
                          "flex h-8 w-[156px] shrink-0 items-center justify-center gap-1 rounded-[var(--r-2)] border px-3 text-[11.5px] font-medium transition-colors",
                          justApplied
                            ? "border-transparent text-[hsl(var(--color-positive))]"
                            : missing.length > 0
                              ? "border-dashed border-[hsl(var(--color-hairline-strong))] text-[hsl(var(--color-text-3))] hover:text-[hsl(var(--color-text))]"
                              : "border-[hsl(var(--color-hairline))] text-[hsl(var(--color-text))] hover:bg-[hsl(var(--color-surface-2))]"
                        )}
                      >
                        {justApplied ? (
                          <>
                            <Check size={11} strokeWidth={2.4} />
                            {t("presets.applied")}
                          </>
                        ) : missing.length > 0 ? (
                          t("presets.fillIn", { field: t(`token.${missing[0]}`) })
                        ) : (
                          t("presets.apply")
                        )}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="anim-fade grid grid-cols-1 gap-3 pb-5 pl-7 pr-3 pt-1 min-[760px]:grid-cols-2">
                        <div className="flex flex-col gap-1.5">
                          <span className="t-meta text-[10.5px] uppercase tracking-wide text-[hsl(var(--color-text-4))]">
                            {t("presets.visible")}
                          </span>
                          <p className="whitespace-pre-line text-[12.5px] leading-[1.55] text-[hsl(var(--color-text))]">
                            {previewVisible || "—"}
                          </p>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <span className="t-meta text-[10.5px] uppercase tracking-wide text-[hsl(var(--color-text-4))]">
                            {t("presets.hidden")}
                          </span>
                          <p className="t-mono whitespace-pre-line text-[11.5px] leading-[1.55] text-[hsl(var(--color-text-2))]">
                            {previewHidden || "—"}
                          </p>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <section className="mt-10 rounded-[var(--r-4)] border border-[hsl(var(--color-hairline))] bg-[hsl(var(--color-surface))] p-5">
        <h3 className="t-h3 mb-2">{t("presets.saveTitle")}</h3>
        <p className="mb-4 text-[12px] leading-[1.55] text-[hsl(var(--color-text-3))]">
          {t("presets.saveHint")}
        </p>
        <div className="flex items-end gap-3">
          <div className="min-w-0 flex-1">
            <Input
              label={t("presets.saveName")}
              placeholder={t("presets.saveNamePlaceholder")}
              value={savePresetName}
              onChange={(e) => setSavePresetName(e.target.value)}
            />
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={!savePresetName.trim() || !visibleConfig.visibleMarkText.trim()}
            onClick={() => {
              const name = savePresetName.trim();
              if (!name) return;
              const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
              const { visibleMarkText, ...styleOverrides } = visibleConfig;
              const preset: WatermarkPreset = {
                id,
                name,
                category: "custom",
                visibleTemplate: visibleMarkText,
                hiddenTemplate: invisibleConfig.hiddenMarkText,
                isBuiltIn: false,
                configOverrides: styleOverrides,
              };
              addCustomPreset(preset);
              setSavePresetName("");
              pushToast({ kind: "success", message: t("presets.saveSuccess") });
            }}
          >
            <Plus size={13} />
            {t("presets.saveAction")}
          </Button>
        </div>
      </section>

      <p className="mt-8 text-[11.5px] text-[hsl(var(--color-text-3))]">
        {t("presets.footer")}
      </p>
    </div>
  );
};
