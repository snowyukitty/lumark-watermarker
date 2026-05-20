import React, { useCallback, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { cn } from "../../lib/utils";
import { useLumarkStore } from "../../lib/store";
import { formatFileSize } from "../../lib/utils";
import { useImageImport } from "./useImageImport";
import { useT } from "../../lib/i18n";
import {
  ChevronLeft,
  ChevronRight,
  ImageOff,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";

/**
 * 48-px square thumbnail. `object-contain` so the entire image is
 * visible — for a watermarking tool the user needs to identify which
 * file they're picking, and a center-cropped square hides edges. If
 * the cached thumbnail JPG is missing for any reason, a placeholder
 * icon is shown instead of a broken-image icon.
 */
const Thumb: React.FC<{ src?: string; alt: string; size?: number }> = ({
  src,
  alt,
  size,
}) => {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[hsl(var(--color-surface-3))] text-[hsl(var(--color-text-4))]">
        <ImageOff size={size ?? 14} strokeWidth={1.6} />
      </div>
    );
  }
  return (
    <img
      src={convertFileSrc(src)}
      alt={alt}
      className="block h-full w-full object-contain"
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
};

export const Workspace: React.FC = () => {
  const images = useLumarkStore((s) => s.images);
  const selectedPath = useLumarkStore((s) => s.selectedImagePath);
  const removeImage = useLumarkStore((s) => s.removeImage);
  const clearImages = useLumarkStore((s) => s.clearImages);
  const selectImage = useLumarkStore((s) => s.selectImage);
  const isDragging = useLumarkStore((s) => s.isDragging);
  const collapsed = useLumarkStore((s) => s.stripCollapsed);
  const setCollapsed = useLumarkStore((s) => s.setStripCollapsed);
  const { openFiles } = useImageImport(true);
  const t = useT();

  // Confirm before wiping the whole working set — one misclick on the
  // 🗑️ button shouldn't lose the user's batch. Mirrors the
  // settings-reset confirmation pattern.
  const handleClearAll = useCallback(() => {
    if (images.length === 0) return;
    if (typeof window === "undefined" || window.confirm(t("workspace.clearConfirm"))) {
      clearImages();
    }
  }, [images.length, clearImages, t]);

  // Collapsed rail: a thin column with just the expand chevron, a
  // count, and tiny thumbnail dots. Width is locked by AppShell.
  if (collapsed) {
    return (
      <div className="flex h-full min-h-0 flex-1 flex-col">
        {isDragging && (
          <div className="drop-overlay">
            <div className="anim-fade flex flex-col items-center gap-2 text-[hsl(var(--color-text))]">
              <Upload size={28} strokeWidth={1.6} />
              <span className="text-[12.5px] font-medium">
                {t("workspace.addMore")}
              </span>
            </div>
          </div>
        )}
        <div className="flex shrink-0 flex-col items-center gap-1 pt-3 pb-2">
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            title={t("workspace.expand")}
            aria-label={t("workspace.expand")}
            className="flex h-7 w-7 items-center justify-center rounded-[var(--r-2)] text-[hsl(var(--color-text-3))] transition-colors hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text))]"
          >
            <ChevronRight size={14} />
          </button>
          <span className="t-num text-[10.5px] font-medium text-[hsl(var(--color-text-3))]">
            {images.length}
          </span>
        </div>

        <div className="scroll-y min-h-0 flex-1 px-2 py-1">
          <ul className="flex flex-col gap-1">
            {images.map((img) => {
              const active = selectedPath === img.path;
              return (
                <li key={img.path}>
                  <button
                    type="button"
                    onClick={() => selectImage(img.path)}
                    title={img.name}
                    aria-label={img.name}
                    className={cn(
                      "relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-[var(--r-2)] bg-[hsl(var(--color-surface-3))] checkerboard transition-shadow",
                      active &&
                        "outline outline-2 outline-[hsl(var(--color-ink))] outline-offset-[-2px]"
                    )}
                  >
                    <Thumb src={img.thumbnailPath} alt={img.name} size={12} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      {isDragging && (
        <div className="drop-overlay">
          <div className="anim-fade flex flex-col items-center gap-2 text-[hsl(var(--color-text))]">
            <Upload size={28} strokeWidth={1.6} />
            <span className="text-[12.5px] font-medium">{t("workspace.addMore")}</span>
          </div>
        </div>
      )}

      <div className="flex shrink-0 items-center justify-between px-4 pb-3 pt-5">
        <div className="flex min-w-0 items-baseline gap-1.5">
          <h3 className="t-h3">{t("workspace.images")}</h3>
          <span className="t-num text-[11px] text-[hsl(var(--color-text-4))]">
            {images.length}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-0">
          <button
            type="button"
            onClick={openFiles}
            title={t("workspace.add")}
            className="flex h-7 w-7 items-center justify-center rounded-[var(--r-2)] text-[hsl(var(--color-text-3))] transition-colors hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text))]"
          >
            <Plus size={13} />
          </button>
          <button
            type="button"
            onClick={handleClearAll}
            disabled={images.length === 0}
            title={t("workspace.clear")}
            aria-label={t("workspace.clear")}
            className="flex h-7 w-7 items-center justify-center rounded-[var(--r-2)] text-[hsl(var(--color-text-3))] transition-colors hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text))] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent disabled:hover:text-[hsl(var(--color-text-3))]"
          >
            <Trash2 size={12} />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title={t("workspace.collapse")}
            aria-label={t("workspace.collapse")}
            className="flex h-7 w-7 items-center justify-center rounded-[var(--r-2)] text-[hsl(var(--color-text-3))] transition-colors hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text))]"
          >
            <ChevronLeft size={13} />
          </button>
        </div>
      </div>

      {/* Compact row list: 48x48 thumb + filename + dims. Far more files
          visible at once than the old card grid. */}
      <div className="scroll-y min-h-0 flex-1 px-2 py-1">
        <ul className="flex flex-col gap-0.5">
          {images.map((img) => {
            const active = selectedPath === img.path;
            return (
              // `group` lives on the wrapper so the remove button can
              // reveal on row hover without being nested inside the
              // row's main <button> (invalid HTML breaks keyboard
              // nav + screen readers).
              <li key={img.path} className="group relative min-w-0">
                <button
                  type="button"
                  onClick={() => selectImage(img.path)}
                  title={img.name}
                  className={cn(
                    "flex w-full min-w-0 items-start gap-2.5 rounded-[var(--r-3)] px-2 py-2 pr-7 text-left transition-colors",
                    active
                      ? "bg-[hsl(var(--color-surface))] shadow-[var(--depth-1)]"
                      : "hover:bg-[hsl(var(--color-surface-hover))]"
                  )}
                >
                  <div
                    className={cn(
                      "relative h-12 w-12 shrink-0 overflow-hidden rounded-[var(--r-2)] bg-[hsl(var(--color-surface-3))] checkerboard",
                      active &&
                        "outline outline-2 outline-[hsl(var(--color-ink))] outline-offset-[-2px]"
                    )}
                  >
                    <Thumb src={img.thumbnailPath} alt={img.name} />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <p
                      className="min-w-0 text-left text-[12px] font-medium leading-[1.35] text-[hsl(var(--color-text))]"
                      style={{
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                        wordBreak: "break-all",
                      }}
                    >
                      {img.name}
                    </p>
                    <p className="t-num min-w-0 truncate text-left text-[10.5px] text-[hsl(var(--color-text-3))]">
                      {img.width}×{img.height} · {formatFileSize(img.size)}
                    </p>
                  </div>
                </button>
                {/* Sibling, not descendant — keyboard focus also reveals
                    it via focus-visible so the action is reachable
                    without a mouse. */}
                <button
                  type="button"
                  aria-label={t("workspace.remove")}
                  title={t("workspace.remove")}
                  onClick={() => removeImage(img.path)}
                  className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-[var(--r-2)] bg-[hsl(var(--color-surface)/0.9)] text-[hsl(var(--color-text-3))] opacity-0 backdrop-blur-sm transition-opacity hover:text-[hsl(var(--color-danger))] focus-visible:opacity-100 focus-visible:outline-none focus-visible:[box-shadow:var(--ring-focus)] group-hover:opacity-100"
                >
                  <X size={11} />
                </button>
              </li>
            );
          })}
        </ul>

        <button
          type="button"
          onClick={openFiles}
          className="mt-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-[var(--r-3)] border border-dashed border-[hsl(var(--color-hairline))] text-[11px] font-medium text-[hsl(var(--color-text-3))] transition-colors hover:border-[hsl(var(--color-hairline-strong))] hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text-2))]"
        >
          <Plus size={11} />
          {t("workspace.addMore")}
        </button>
      </div>
    </div>
  );
};
