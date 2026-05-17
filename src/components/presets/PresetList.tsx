import React, { useCallback, useMemo, useState } from "react";
import { useLumarkStore } from "../../lib/store";
import { replaceTokens, TOKEN_DEFINITIONS } from "../../lib/tokens";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import type { WatermarkPreset, TokenField } from "../../lib/types";
import { Check, Layers, ChevronDown, ChevronUp } from "lucide-react";

const CATEGORY_LABELS: Record<string, string> = {
  verification: "Verification",
  protection: "Protection",
  social: "Social",
  custom: "Custom",
};

export const PresetList: React.FC = () => {
  const presets = useLumarkStore((s) => s.presets);
  const tokenValues = useLumarkStore((s) => s.tokenValues);
  const setTokenValues = useLumarkStore((s) => s.setTokenValues);
  const setVisibleConfig = useLumarkStore((s) => s.setVisibleConfig);
  const setInvisibleConfig = useLumarkStore((s) => s.setInvisibleConfig);

  const [expandedPreset, setExpandedPreset] = useState<string | null>(null);
  const [appliedPreset, setAppliedPreset] = useState<string | null>(null);

  // Group presets by category
  const grouped = useMemo(() => {
    const groups: Record<string, WatermarkPreset[]> = {};
    for (const preset of presets) {
      if (!groups[preset.category]) groups[preset.category] = [];
      groups[preset.category].push(preset);
    }
    return groups;
  }, [presets]);

  // Apply preset
  const handleApply = useCallback(
    (preset: WatermarkPreset) => {
      const visibleText = replaceTokens(preset.visibleTemplate, tokenValues);
      const hiddenText = replaceTokens(preset.hiddenTemplate, tokenValues);

      setVisibleConfig({
        visibleMarkText: visibleText,
        ...(preset.configOverrides ?? {}),
      });
      setInvisibleConfig({
        hiddenMarkText: hiddenText,
      });

      setAppliedPreset(preset.id);
      setTimeout(() => setAppliedPreset(null), 2000);
    },
    [tokenValues, setVisibleConfig, setInvisibleConfig]
  );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-5 min-[1440px]:gap-5 min-[1440px]:p-6">
      <div>
        <p className="section-label">Presets</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[hsl(var(--color-text))]">
          Purpose-built watermark language
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[hsl(var(--color-text-secondary))]">
          Presets fill the visible mark and hidden mark independently, using
          the same local token values.
        </p>
      </div>

      {/* Token inputs */}
      <div className="panel-card min-w-0 p-4">
        <div className="mb-4 flex min-w-0 items-center justify-between gap-4">
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-[hsl(var(--color-text))]">
              Token Values
            </h4>
            <p className="caption mt-1 break-words">
              Used by templates such as {"{purpose}"}, {"{platform}"}, and {"{date}"}.
            </p>
          </div>
          <Badge variant="brand">Local</Badge>
        </div>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
          {(Object.keys(TOKEN_DEFINITIONS) as TokenField[]).map((field) => (
            <Input
              key={field}
              label={TOKEN_DEFINITIONS[field].label}
              placeholder={TOKEN_DEFINITIONS[field].placeholder}
              value={tokenValues[field]}
              onChange={(e) =>
                setTokenValues({ [field]: e.target.value })
              }
            />
          ))}
        </div>
      </div>

      {/* Preset cards grouped by category */}
      {Object.entries(grouped).map(([category, categoryPresets]) => (
        <div key={category} className="flex flex-col gap-3">
          <h4 className="section-label px-1">
            {CATEGORY_LABELS[category] ?? category}
          </h4>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {categoryPresets.map((preset) => {
              const isExpanded = expandedPreset === preset.id;
              const justApplied = appliedPreset === preset.id;
              const previewVisible = replaceTokens(
                preset.visibleTemplate,
                tokenValues
              );
              const previewHidden = replaceTokens(
                preset.hiddenTemplate,
                tokenValues
              );

              return (
                <div
                  key={preset.id}
                  className="panel-card min-w-0 overflow-hidden p-3 transition-all duration-[var(--transition-normal)] hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]"
                >
                {/* Card header */}
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] bg-[hsl(var(--color-brand-subtle))] text-[hsl(var(--color-brand))]">
                        <Layers size={15} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[hsl(var(--color-text))]">
                          {preset.name}
                        </p>
                        <Badge>{CATEGORY_LABELS[preset.category] ?? preset.category}</Badge>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPreset(isExpanded ? null : preset.id)
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] text-[hsl(var(--color-text-tertiary))] transition-colors hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text-secondary))]"
                    >
                      {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2 min-[700px]:grid-cols-2">
                    <div className="rounded-[var(--radius-md)] border border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-surface-muted)/0.55)] p-2.5">
                      <p className="section-label mb-2">Visible</p>
                      <p className="line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-[hsl(var(--color-text-secondary))]">
                        {previewVisible || "Fill in token values to preview."}
                      </p>
                    </div>
                    <div className="rounded-[var(--radius-md)] border border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-surface-muted)/0.55)] p-2.5">
                      <p className="section-label mb-2">Hidden</p>
                      <p className="line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-[hsl(var(--color-text-secondary))]">
                        {previewHidden || "Fill in token values to preview."}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      className="flex-1"
                      onClick={() => handleApply(preset)}
                    >
                      {justApplied ? (
                        <>
                          <Check size={14} /> Applied!
                        </>
                      ) : (
                        "Apply Preset"
                      )}
                    </Button>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 border-t border-[hsl(var(--color-border-subtle))] pt-3 animate-slide-down">
                      <p className="caption">
                        Required tokens: {preset.requiredTokens.map((field) => `{${field}}`).join(", ")}
                      </p>
                    </div>
                  )}
              </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};
