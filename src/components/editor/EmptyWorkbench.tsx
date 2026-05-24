import React, { useCallback } from "react";
import { useLumarkStore } from "../../lib/store";
import { Button } from "../ui/Button";
import { useImageImport } from "./useImageImport";
import { useT } from "../../lib/i18n";
import { Clock, Upload, Wand2, X } from "lucide-react";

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
  const { openFiles, reopenPaths } = useImageImport(true);
  const t = useT();

  const handleReopen = useCallback(
    async (path: string) => {
      await reopenPaths([path]);
    },
    [reopenPaths]
  );

  const handleReopenAll = useCallback(async () => {
    if (recentImagePaths.length === 0) return;
    await reopenPaths(recentImagePaths.slice(0, 8));
  }, [recentImagePaths, reopenPaths]);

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

      <div className="anim-slide-up relative z-10 flex h-full w-full items-center justify-center px-8 py-12">
        <div className="flex w-full max-w-[560px] flex-col items-center text-center">
          {/* Sample preview tile — bigger, more product cue */}
          <div className="mb-10 flex w-full max-w-[340px] justify-center">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[14px] border border-[hsl(var(--color-hairline))] checkerboard shadow-[var(--depth-3)]">
              <div className="absolute inset-0 bg-gradient-to-br from-[hsl(220_18%_72%/0.55)] via-[hsl(220_12%_84%/0.42)] to-[hsl(220_14%_90%/0.32)]" />
              <span
                className="t-mono absolute bottom-3 right-3 text-[10.5px] font-semibold tracking-wider"
                style={{
                  color: "rgba(255,255,255,0.82)",
                  textShadow: "0 1px 2px rgba(0,0,0,0.34)",
                }}
              >
                © draft · 2026
              </span>
              <span
                className="t-mono absolute left-3 top-3 rounded-[6px] bg-[hsl(225_14%_15%/0.78)] px-2 py-[3px] text-[9.5px] font-medium tracking-tight"
                style={{ color: "rgba(255,255,255,0.86)" }}
              >
                preview.jpg
              </span>
            </div>
          </div>

          <span className="pip-trust">
            <span className="pip-trust-dot" />
            {t("empty.trust")}
          </span>

          <h1 className="t-display mt-6 text-balance">{t("empty.title")}</h1>

          <p className="t-body mt-3 max-w-[440px] text-[13.5px] leading-[1.65]">
            {t("empty.body")}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
            <Button variant="primary" size="lg" onClick={openFiles}>
              <Upload size={14} strokeWidth={1.8} />
              {t("empty.browse")}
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
            <div className="anim-fade mt-9 flex w-full max-w-[480px] flex-col items-center gap-2.5">
              <div className="flex items-center gap-2 text-[11px] text-[hsl(var(--color-text-3))]">
                <Clock size={11} strokeWidth={1.6} />
                <span className="font-medium uppercase tracking-wider">
                  {t("empty.recent")}
                </span>
                <button
                  type="button"
                  onClick={clearRecentImages}
                  title={t("empty.clearRecent")}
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
