import React, { useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { cn } from "../../lib/utils";
import { useLumarkStore } from "../../lib/store";
import { formatFileSize } from "../../lib/utils";
import { useImageImport } from "./useImageImport";
import { useT } from "../../lib/i18n";
import { ImageOff, Plus, Trash2, Upload, X } from "lucide-react";

/**
 * Thumbnail tile.
 * Renders the cached thumbnail JPG that Rust writes into the app cache
 * (safe to load via the scoped asset protocol). If the cache file is
 * unavailable for any reason, the tile shows a graceful placeholder
 * instead of a broken-image icon.
 */
const Thumb: React.FC<{ src?: string; alt: string }> = ({ src, alt }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[hsl(var(--color-surface-3))] text-[hsl(var(--color-text-4))]">
        <ImageOff size={16} strokeWidth={1.6} />
      </div>
    );
  }
  return (
    <img
      src={convertFileSrc(src)}
      alt={alt}
      className="block h-full w-full object-cover"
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
  const { openFiles } = useImageImport(true);
  const t = useT();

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
            onClick={clearImages}
            title={t("workspace.clear")}
            className="flex h-7 w-7 items-center justify-center rounded-[var(--r-2)] text-[hsl(var(--color-text-3))] transition-colors hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text))]"
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      <div className="scroll-y min-h-0 flex-1 px-2 py-1">
        <ul className="flex flex-col gap-0.5">
          {images.map((img) => {
            const active = selectedPath === img.path;
            return (
              <li key={img.path} className="min-w-0">
                <button
                  type="button"
                  onClick={() => selectImage(img.path)}
                  className={cn("thumb group", active && "thumb-active")}
                >
                  <div className="thumb-tile checkerboard">
                    <Thumb src={img.thumbnailPath} alt={img.name} />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeImage(img.path);
                      }}
                      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-[var(--r-2)] bg-[hsl(var(--color-canvas)/0.85)] text-[hsl(var(--color-text-2))] opacity-0 backdrop-blur-sm transition-all hover:bg-[hsl(var(--color-ink))] hover:text-[hsl(var(--color-text-on-ink))] group-hover:opacity-100"
                      title={t("workspace.remove")}
                    >
                      <X size={10} />
                    </button>
                  </div>
                  <div className="flex min-w-0 flex-col gap-0.5 px-0.5">
                    <p className="min-w-0 truncate text-left text-[11.5px] font-medium text-[hsl(var(--color-text))]">
                      {img.name}
                    </p>
                    <p className="t-num min-w-0 truncate text-left text-[10.5px] text-[hsl(var(--color-text-3))]">
                      {img.width}×{img.height} · {formatFileSize(img.size)}
                    </p>
                  </div>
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
