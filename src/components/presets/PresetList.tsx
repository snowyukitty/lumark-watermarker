import React, { useCallback, useEffect, useMemo, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useLumarkStore, defaultVisibleConfig } from "../../lib/store";
import { replaceTokens, TOKEN_DEFINITIONS } from "../../lib/tokens";
import { renderPresetPreview, savePreset } from "../../lib/tauri";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { useT } from "../../lib/i18n";
import { cn } from "../../lib/utils";
import type {
  WatermarkPreset,
  TokenField,
  VisibleWatermarkConfig,
} from "../../lib/types";
import { Check, ChevronDown, Plus } from "lucide-react";

type PreviewState =
  | { kind: "loading" }
  | { kind: "ready"; path: string }
  | { kind: "error"; message: string };

export const PresetList: React.FC = () => {
  const presets = useLumarkStore((s) => s.presets);
  const tokenValues = useLumarkStore((s) => s.tokenValues);
  const setTokenValues = useLumarkStore((s) => s.setTokenValues);
  const visibleConfig = useLumarkStore((s) => s.visibleConfig);
  const invisibleConfig = useLumarkStore((s) => s.invisibleConfig);
  const setVisibleConfig = useLumarkStore((s) => s.setVisibleConfig);
  const setInvisibleConfig = useLumarkStore((s) => s.setInvisibleConfig);
  const addCustomPreset = useLumarkStore((s) => s.addCustomPreset);
  const setSidebarPanel = useLumarkStore((s) => s.setSidebarPanel);
  const pushToast = useLumarkStore((s) => s.pushToast);
  const t = useT();

  const [appliedPreset, setAppliedPreset] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Record<string, PreviewState>>({});
  const [savePresetName, setSavePresetName] = useState("");

  const grouped = useMemo(() => {
    const groups: Record<string, WatermarkPreset[]> = {};
    for (const preset of presets) {
      if (!groups[preset.category]) groups[preset.category] = [];
      groups[preset.category].push(preset);
    }
    return groups;
  }, [presets]);

  // Render preview thumbnails for every preset whenever the token
  // values change. Debounced so quick edits don't fire N renders per
  // keystroke; the Rust cache makes repeat renders cheap, but we
  // still avoid the round-trip storm.
  useEffect(() => {
    const handle = window.setTimeout(() => {
      let cancelled = false;
      presets.forEach(async (preset) => {
        const visibleText = replaceTokens(preset.visibleTemplate, tokenValues);
        if (!visibleText.trim()) {
          if (!cancelled) {
            setPreviews((p) => ({
              ...p,
              [preset.id]: {
                kind: "error",
                message: "empty-text",
              },
            }));
          }
          return;
        }
        const config: VisibleWatermarkConfig = {
          ...defaultVisibleConfig,
          ...(preset.configOverrides ?? {}),
          visibleMarkText: visibleText,
        };
        if (!cancelled) {
          setPreviews((p) => ({ ...p, [preset.id]: { kind: "loading" } }));
        }
        try {
          const path = await renderPresetPreview({
            presetId: preset.id,
            visibleText,
            config,
          });
          if (!cancelled) {
            setPreviews((p) => ({
              ...p,
              [preset.id]: { kind: "ready", path },
            }));
          }
        } catch (e) {
          if (!cancelled) {
            const message = e instanceof Error ? e.message : String(e);
            setPreviews((p) => ({
              ...p,
              [preset.id]: { kind: "error", message },
            }));
          }
        }
      });
      return () => {
        cancelled = true;
      };
    }, 300);
    return () => window.clearTimeout(handle);
  }, [presets, tokenValues]);

  const handleApply = useCallback(
    (preset: WatermarkPreset) => {
      const visibleText = replaceTokens(preset.visibleTemplate, tokenValues);
      const hiddenText = replaceTokens(preset.hiddenTemplate, tokenValues);

      setVisibleConfig({
        visibleMarkText: visibleText,
        ...(preset.configOverrides ?? {}),
      });
      setInvisibleConfig({ hiddenMarkText: hiddenText });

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
          {(Object.keys(TOKEN_DEFINITIONS) as TokenField[]).map((field) => (
            <Input
              key={field}
              label={t(`token.${field}`)}
              placeholder={TOKEN_DEFINITIONS[field].placeholder}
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
                const previewVisible = replaceTokens(
                  preset.visibleTemplate,
                  tokenValues
                );
                const previewHidden = replaceTokens(
                  preset.hiddenTemplate,
                  tokenValues
                );
                const firstLine =
                  previewVisible.split("\n")[0] || "—";
                const previewState = previews[preset.id];

                return (
                  <li key={preset.id} className="group">
                    <div className="flex items-center justify-between gap-4 py-3.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(isExpanded ? null : preset.id)
                        }
                        className="flex min-w-0 flex-1 items-center gap-4 text-left"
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

                      <PresetPreviewChip
                        state={previewState}
                        altLabel={t("presets.previewAlt")}
                        loadingLabel={t("presets.previewLoading")}
                        errorLabel={t("presets.previewUnavailable")}
                      />

                      <button
                        type="button"
                        onClick={() => handleApply(preset)}
                        className={cn(
                          "flex h-8 shrink-0 items-center gap-1 rounded-[var(--r-2)] px-3 text-[11.5px] font-medium transition-colors",
                          justApplied
                            ? "text-[hsl(var(--color-positive))]"
                            : "text-[hsl(var(--color-text-3))] opacity-0 hover:bg-[hsl(var(--color-surface-2))] hover:text-[hsl(var(--color-text))] group-hover:opacity-100 focus-visible:opacity-100"
                        )}
                      >
                        {justApplied ? (
                          <>
                            <Check size={11} strokeWidth={2.4} />
                            {t("presets.applied")}
                          </>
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
                        <div className="text-[11px] text-[hsl(var(--color-text-4))] min-[760px]:col-span-2">
                          {t("presets.tokens")}:{" "}
                          {preset.requiredTokens
                            .map((f) => `{${f}}`)
                            .join("  ")}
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
            onClick={async () => {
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
                requiredTokens: [],
                isBuiltIn: false,
                configOverrides: styleOverrides,
              };
              addCustomPreset(preset);
              await savePreset(preset).catch(() => {});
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

interface PresetPreviewChipProps {
  state: PreviewState | undefined;
  altLabel: string;
  loadingLabel: string;
  errorLabel: string;
}

const PresetPreviewChip: React.FC<PresetPreviewChipProps> = ({
  state,
  altLabel,
  loadingLabel,
  errorLabel,
}) => {
  const baseClasses =
    "relative h-12 w-[88px] shrink-0 overflow-hidden rounded-[var(--r-1)] border border-[hsl(var(--color-hairline-soft))] bg-[hsl(var(--color-surface-2))]";

  if (state?.kind === "ready") {
    return (
      <div className={baseClasses}>
        <img
          src={convertFileSrc(state.path)}
          alt={altLabel}
          className="h-full w-full object-cover"
          draggable={false}
        />
      </div>
    );
  }

  if (state?.kind === "error") {
    return (
      <div
        className={cn(
          baseClasses,
          "flex items-center justify-center text-center text-[9.5px] leading-tight text-[hsl(var(--color-text-4))]"
        )}
        title={errorLabel}
      >
        {errorLabel}
      </div>
    );
  }

  return (
    <div
      className={cn(baseClasses, "animate-pulse")}
      aria-label={loadingLabel}
    />
  );
};
