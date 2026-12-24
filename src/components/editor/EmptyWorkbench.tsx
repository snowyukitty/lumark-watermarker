import React, { useCallback } from "react";
import { useLumarkStore } from "../../lib/store";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { useImageImport } from "./useImageImport";
import { useT } from "../../lib/i18n";
import { SampleScenes } from "./SampleScenes";
import { undrawableCharacters, useEngineReady } from "../../lib/wasmEngine";
import { Clock, Loader2, Upload, Wand2, X } from "lucide-react";

function basename(p: string): string {
  // Works for both Windows backslash and POSIX forward-slash paths.
  const idx = Math.max(p.lastIndexOf("\\"), p.lastIndexOf("/"));
  return idx >= 0 ? p.slice(idx + 1) : p;
}

export const EmptyWorkbench: React.FC = () => {
  const isDragging = useLumarkStore((s) => s.isDragging);
  const setSidebarPanel = useLumarkStore((s) => s.setSidebarPanel);
  const recentImagePaths = useLumarkStore((s) => s.recentImagePaths);
  const clearRecentImages = useLumarkStore((s) => s.clearRecentImages);
  const importProgress = useLumarkStore((s) => s.importProgress);
  const config = useLumarkStore((s) => s.visibleConfig);
  const setConfig = useLumarkStore((s) => s.setVisibleConfig);
  const engineReady = useEngineReady();
  const { openFiles, importPaths } = useImageImport(true);
  const t = useT();

  const undrawable = engineReady ? undrawableCharacters(config.visibleMarkText) : "";

  const handleReopen = useCallback((path: string) => importPaths([path]), [importPaths]);

  const handleReopenAll = useCallback(async () => {
    if (recentImagePaths.length === 0) return;
    await importPaths(recentImagePaths.slice(0, 8));
  }, [recentImagePaths, importPaths]);

  const recentChips = recentImagePaths.slice(0, 4);
  const hasRecent = recentChips.length > 0;

  return (
    <div className="region relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      {isDragging && (
        <div className="drop-overlay">
          <div className="anim-fade flex flex-col items-center gap-2 text-[hsl(var(--color-text))]">
            <Upload size={32} strokeWidth={1.6} />
            <span className="text-[13px] font-medium">
              {t("empty.dropToStart")}
            </span>
          </div>
        </div>
      )}

      <div className="scroll-y anim-slide-up relative z-10 h-full w-full">
        <div className="mx-auto flex min-h-full w-full max-w-[640px] flex-col items-center justify-center px-8 pb-14 pt-8 text-center">
          <span className="pip-trust">
            <span className="pip-trust-dot" />
            {t("empty.trust")}
          </span>

          <h1 className="t-display mt-4 text-balance">{t("empty.title")}</h1>

          <p className="t-body mt-3 max-w-[440px] text-[13.5px] leading-[1.65]">
            {t("empty.body")}
          </p>

          <div className="mt-7 w-full">
            <SampleScenes config={config} />
          </div>

          {/* The first step of the job, before any file is open: the
              samples above answer every keystroke. */}
          <div className="mt-4 w-full max-w-[470px] text-left">
            <Input
              label={t("empty.markLabel")}
              placeholder={t("looks.sampleText")}
              value={config.visibleMarkText}
              onChange={(e) => setConfig({ visibleMarkText: e.target.value })}
              onKeyDown={(e) => {
                // Not while an input method is still composing Japanese
                // or Chinese: there Enter only confirms the word.
                if (e.key === "Enter" && !e.nativeEvent.isComposing) void openFiles();
              }}
              description={t("empty.markHint")}
              error={
                undrawable ? t("export.cannotDraw", { characters: undrawable }) : undefined
              }
              className="h-10 text-[14px]"
              autoComplete="off"
              spellCheck={false}
            />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <Button
              variant="primary"
              size="lg"
              onClick={openFiles}
              disabled={importProgress !== null}
            >
              {importProgress ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Upload size={14} strokeWidth={1.8} />
              )}
              <span role="status">
                {importProgress
                  ? t("import.progress", { ...importProgress })
                  : t("empty.browse")}
              </span>
            </Button>
            <Button
              variant="secondary"
              size="lg"
              onClick={() => setSidebarPanel("presets")}
            >
              <Wand2 size={14} strokeWidth={1.8} />
              {t("empty.preset")}
            </Button>
          </div>

          <p className="t-meta mt-4 text-[11.5px] text-[hsl(var(--color-text-4))]">
            {t("empty.dragHintFolder")}
          </p>

          {hasRecent && (
            <div className="anim-fade mt-6 flex w-full max-w-[480px] flex-col items-center gap-2.5">
              <div className="flex items-center gap-2 text-[11px] text-[hsl(var(--color-text-3))]">
                <Clock size={11} strokeWidth={1.6} />
                <span className="font-medium uppercase tracking-wider">
                  {t("empty.recent")}
                </span>
                <button
                  type="button"
                  onClick={clearRecentImages}
                  title={t("empty.clearRecent")}
                  aria-label={t("empty.clearRecent")}
                  className="ml-1 flex h-5 w-5 items-center justify-center rounded-[var(--r-2)] text-[hsl(var(--color-text-4))] transition-colors hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text-2))]"
                >
                  <X size={11} />
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {recentChips.map((path) => (
                  <button
                    key={path}
                    type="button"
                    title={path}
                    onClick={() => handleReopen(path)}
                    className="max-w-[200px] truncate rounded-[var(--r-full)] border border-[hsl(var(--color-hairline))] bg-[hsl(var(--color-surface))] px-3 py-1 text-[11.5px] text-[hsl(var(--color-text-2))] transition-colors hover:border-[hsl(var(--color-hairline-strong))] hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text))]"
                  >
                    {basename(path)}
                  </button>
                ))}
                {recentImagePaths.length > recentChips.length && (
                  <button
                    type="button"
                    onClick={handleReopenAll}
                    className="rounded-[var(--r-full)] px-3 py-1 text-[11.5px] font-medium text-[hsl(var(--color-text-3))] transition-colors hover:text-[hsl(var(--color-text))]"
                  >
                    {t("empty.reopenAll", { n: Math.min(recentImagePaths.length, 8) })}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-5 left-1/2 z-10 -translate-x-1/2 text-[10.5px] font-medium tracking-wide text-[hsl(var(--color-text-4))]">
        PNG · JPG · WebP
      </div>
    </div>
  );
};
