import React, { useCallback, useState } from "react";
import { VisibleWatermarkPanel } from "../watermark/VisibleWatermarkPanel";
import { ImageWatermarkPanel } from "../watermark/ImageWatermarkPanel";
import { InvisibleWatermarkPanel } from "../watermark/InvisibleWatermarkPanel";
import { useT } from "../../lib/i18n";
import {
  sanitizeImageWatermarkConfig,
  sanitizeVisibleConfig,
  useLumarkStore,
} from "../../lib/store";
import { cn } from "../../lib/utils";
import { Save, FolderOpen, User, Globe } from "lucide-react";
import {
  saveProfile,
  loadProfile,
  saveProfileDialog,
  openProfileDialog,
} from "../../lib/tauri";

export const Inspector: React.FC = () => {
  const t = useT();
  const selectedPath = useLumarkStore((s) => s.selectedImagePath);
  const imageOverrides = useLumarkStore((s) => s.imageOverrides);
  const setImageOverride = useLumarkStore((s) => s.setImageOverride);
  const clearImageOverride = useLumarkStore((s) => s.clearImageOverride);

  const hasOverride = selectedPath ? selectedPath in imageOverrides : false;

  const visibleConfig = useLumarkStore((s) => s.visibleConfig);
  const imageWatermarkConfig = useLumarkStore((s) => s.imageWatermarkConfig);
  const invisibleConfig = useLumarkStore((s) => s.invisibleConfig);
  const tokenValues = useLumarkStore((s) => s.tokenValues);
  const setVisibleConfig = useLumarkStore((s) => s.setVisibleConfig);
  const setImageWatermarkConfig = useLumarkStore((s) => s.setImageWatermarkConfig);
  const setInvisibleConfig = useLumarkStore((s) => s.setInvisibleConfig);
  const setTokenValues = useLumarkStore((s) => s.setTokenValues);
  const pushToast = useLumarkStore((s) => s.pushToast);
  const [busy, setBusy] = useState(false);

  const handleSave = useCallback(async () => {
    setBusy(true);
    try {
      const path = await saveProfileDialog();
      if (!path) return;
      await saveProfile(path, {
        name: path.split(/[/\\]/).pop()?.replace(/\.lumark$/, "") ?? "profile",
        visibleConfig,
        imageWatermarkConfig,
        invisibleConfig,
        tokenValues,
      });
      pushToast({ kind: "success", message: t("profile.saved") });
    } catch (e) {
      pushToast({
        kind: "error",
        message: t("profile.saveError", {
          error: e instanceof Error ? e.message : String(e),
        }),
      });
    } finally {
      setBusy(false);
    }
  }, [visibleConfig, imageWatermarkConfig, invisibleConfig, tokenValues, pushToast, t]);

  const handleLoad = useCallback(async () => {
    setBusy(true);
    try {
      const path = await openProfileDialog();
      if (!path) return;
      const profile = await loadProfile(path);
      // A profile from an older version lacks newer settings. Fill them
      // in, or they would keep whatever the editor shows right now.
      if (profile.visibleConfig)
        setVisibleConfig(sanitizeVisibleConfig(profile.visibleConfig));
      if (profile.imageWatermarkConfig)
        setImageWatermarkConfig(sanitizeImageWatermarkConfig(profile.imageWatermarkConfig));
      if (profile.invisibleConfig) setInvisibleConfig(profile.invisibleConfig);
      if (profile.tokenValues) setTokenValues(profile.tokenValues);
      pushToast({ kind: "success", message: t("profile.loaded") });
    } catch (e) {
      pushToast({
        kind: "error",
        message: t("profile.loadError", {
          error: e instanceof Error ? e.message : String(e),
        }),
      });
    } finally {
      setBusy(false);
    }
  }, [setVisibleConfig, setImageWatermarkConfig, setInvisibleConfig, setTokenValues, pushToast, t]);

  return (
    <aside className="area-inspector region glass-panel flex h-full min-h-0 flex-col divide-l anim-scale-in">
      <div className="flex shrink-0 items-start justify-between gap-2 px-5 pb-4 pt-5">
        <div className="flex flex-col gap-1">
          <span className="t-kicker">{t("inspector.kicker")}</span>
          <h2 className="t-h1">{t("inspector.title")}</h2>
        </div>
        <div className="flex shrink-0 gap-1 pt-1">
          <button
            type="button"
            onClick={handleLoad}
            disabled={busy}
            title={t("profile.load")}
            aria-label={t("profile.load")}
            className="flex h-7 w-7 items-center justify-center rounded-[var(--r-2)] text-[hsl(var(--color-text-3))] transition-colors hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text))]"
          >
            <FolderOpen size={14} strokeWidth={1.6} />
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={busy}
            title={t("profile.save")}
            aria-label={t("profile.save")}
            className="flex h-7 w-7 items-center justify-center rounded-[var(--r-2)] text-[hsl(var(--color-text-3))] transition-colors hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text))]"
          >
            <Save size={14} strokeWidth={1.6} />
          </button>
        </div>
      </div>

      {selectedPath && (
        <div className="flex shrink-0 items-center gap-2 border-t border-[hsl(var(--color-hairline))] px-5 py-2.5">
          <button
            type="button"
            onClick={() => {
              if (hasOverride) {
                clearImageOverride(selectedPath);
              } else {
                setImageOverride(selectedPath, {});
              }
            }}
            className={cn(
              "flex items-center gap-1.5 rounded-[var(--r-2)] px-2.5 py-1 text-[11px] font-medium transition-colors",
              hasOverride
                ? "bg-[hsl(var(--color-ink)/0.1)] text-[hsl(var(--color-ink))]"
                : "text-[hsl(var(--color-text-3))] hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text-2))]"
            )}
          >
            {hasOverride ? (
              <User size={12} strokeWidth={1.8} />
            ) : (
              <Globe size={12} strokeWidth={1.8} />
            )}
            {hasOverride
              ? t("inspector.perImage")
              : t("inspector.global")}
          </button>
          {hasOverride && (
            <span className="text-[10.5px] text-[hsl(var(--color-text-3))]">
              {t("inspector.perImageHint")}
            </span>
          )}
        </div>
      )}

      <div className="scroll-y min-h-0 flex-1">
        <VisibleWatermarkPanel />
        <ImageWatermarkPanel />
        <InvisibleWatermarkPanel />
      </div>
    </aside>
  );
};
