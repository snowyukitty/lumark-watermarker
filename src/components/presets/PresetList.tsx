import React, { useCallback, useMemo, useState } from "react";
import { useLumarkStore } from "../../lib/store";
import { replaceTokens, TOKEN_DEFINITIONS } from "../../lib/tokens";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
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
    <div className="flex flex-col gap-4 p-4">
      {/* Token inputs */}
      <div className="flex flex-col gap-3 p-3 rounded-[var(--radius-lg)] bg-[hsl(var(--color-bg-secondary))] border border-[hsl(var(--color-border))]">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--color-text-secondary))]">
          Token Values
        </h4>
        {(Object.keys(TOKEN_DEFINITIONS) as TokenField[]).map((field) => (
          <Input
            key={field}
            label={`${TOKEN_DEFINITIONS[field].label} — ${TOKEN_DEFINITIONS[field].labelZh}`}
            placeholder={TOKEN_DEFINITIONS[field].placeholder}
            value={tokenValues[field]}
            onChange={(e) =>
              setTokenValues({ [field]: e.target.value })
            }
          />
        ))}
      </div>

      {/* Preset cards grouped by category */}
      {Object.entries(grouped).map(([category, categoryPresets]) => (
        <div key={category} className="flex flex-col gap-1.5">
          <h4 className="text-[10px] uppercase tracking-wider font-semibold text-[hsl(var(--color-text-tertiary))] px-1">
            {CATEGORY_LABELS[category] ?? category}
          </h4>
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
                className="rounded-[var(--radius-md)] border border-[hsl(var(--color-border))] overflow-hidden transition-all duration-[var(--transition-normal)]"
              >
                {/* Card header */}
                <button
                  onClick={() =>
                    setExpandedPreset(isExpanded ? null : preset.id)
                  }
                  className="flex items-center justify-between w-full px-3 py-2.5 text-left hover:bg-[hsl(var(--color-surface-hover))] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Layers size={14} className="text-[hsl(var(--color-brand))]" />
                    <span className="text-sm font-medium text-[hsl(var(--color-text))]">
                      {preset.name}
                    </span>
                  </div>
                  {isExpanded ? (
                    <ChevronUp size={14} className="text-[hsl(var(--color-text-tertiary))]" />
                  ) : (
                    <ChevronDown size={14} className="text-[hsl(var(--color-text-tertiary))]" />
                  )}
                </button>

                {/* Expanded content */}
                {isExpanded && (
                  <div className="px-3 pb-3 border-t border-[hsl(var(--color-border))] animate-slide-down">
                    {/* Preview */}
                    <div className="mt-2.5 flex flex-col gap-2">
                      <div className="p-2.5 rounded-[var(--radius-sm)] bg-[hsl(var(--color-bg-secondary))] text-xs whitespace-pre-line text-[hsl(var(--color-text-secondary))] leading-relaxed">
                        <p className="mb-1 text-[10px] uppercase tracking-wider font-semibold text-[hsl(var(--color-text-tertiary))]">
                          Visible
                        </p>
                        {previewVisible || (
                          <span className="text-[hsl(var(--color-text-tertiary))] italic">
                            Fill in token values above to preview
                          </span>
                        )}
                      </div>
                      <div className="p-2.5 rounded-[var(--radius-sm)] bg-[hsl(var(--color-bg-secondary))] text-xs whitespace-pre-line text-[hsl(var(--color-text-secondary))] leading-relaxed">
                        <p className="mb-1 text-[10px] uppercase tracking-wider font-semibold text-[hsl(var(--color-text-tertiary))]">
                          Hidden
                        </p>
                        {previewHidden || (
                          <span className="text-[hsl(var(--color-text-tertiary))] italic">
                            Fill in token values above to preview
                          </span>
                        )}
                      </div>
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      className="w-full mt-2.5"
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
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
};
