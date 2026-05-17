import React from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { cn } from "../../lib/utils";
import { useLumarkStore } from "../../lib/store";
import { formatFileSize, formatDimensions } from "../../lib/utils";
import { Button } from "../ui/Button";
import { useImageImport } from "./useImageImport";
import { ImagePlus, Trash2, Upload, X } from "lucide-react";

export const Workspace: React.FC = () => {
  const images = useLumarkStore((s) => s.images);
  const selectedPath = useLumarkStore((s) => s.selectedImagePath);
  const removeImage = useLumarkStore((s) => s.removeImage);
  const clearImages = useLumarkStore((s) => s.clearImages);
  const selectImage = useLumarkStore((s) => s.selectImage);
  const isDragging = useLumarkStore((s) => s.isDragging);
  const { openFiles } = useImageImport(true);

  // --- Image list ---
  return (
    <div className="flex h-full min-h-0 flex-col">
      {isDragging && (
        <div className="drag-overlay">
          <div className="flex flex-col items-center gap-3 animate-scale-in">
            <Upload size={48} className="text-[hsl(var(--color-brand))]" />
            <span className="text-lg font-semibold text-[hsl(var(--color-brand))]">
              Drop to add more images
            </span>
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex items-center justify-between border-b border-[hsl(var(--color-border-subtle))] px-3 py-3">
        <div>
          <p className="section-label">Images</p>
          <p className="mt-1 truncate text-xs font-semibold text-[hsl(var(--color-text-secondary))]">
            {images.length} image{images.length > 1 ? "s" : ""}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={openFiles} className="px-2">
            <ImagePlus size={14} />
            <span className="compact-hidden min-[1440px]:inline">Add</span>
          </Button>
          <Button variant="ghost" size="sm" onClick={clearImages} className="px-2.5">
            <Trash2 size={14} />
          </Button>
        </div>
      </div>

      {/* Image thumbnails */}
      <div className="flex-1 overflow-y-auto p-2.5">
        <div className="flex flex-col gap-1.5">
          {images.map((img) => (
            <button
              key={img.path}
              onClick={() => selectImage(img.path)}
              className={cn(
                "group flex w-full items-center gap-2.5 rounded-[var(--radius-md)] px-2 py-2",
                "text-left transition-all duration-[var(--transition-fast)]",
                "cursor-pointer group",
                selectedPath === img.path
                  ? "bg-[hsl(var(--color-surface-elevated))] shadow-[var(--shadow-sm)]"
                  : "hover:bg-[hsl(var(--color-surface-hover)/0.68)]"
              )}
            >
              {/* Thumbnail */}
              <div className="h-11 w-11 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-bg-tertiary))] checkerboard">
                <img
                  src={convertFileSrc(img.path)}
                  alt={img.name}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <p className="truncate text-xs font-semibold text-[hsl(var(--color-text))]">
                  {img.name}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-[hsl(var(--color-text-tertiary))]">
                  {formatDimensions(img.width, img.height)} · {formatFileSize(img.size)}
                </p>
              </div>

              {/* Remove */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  removeImage(img.path);
                }}
                className="rounded-[var(--radius-sm)] p-1 text-[hsl(var(--color-text-tertiary))] opacity-0 transition-all hover:bg-[hsl(var(--color-danger-subtle))] hover:text-[hsl(var(--color-danger))] group-hover:opacity-100"
              >
                <X size={12} />
              </button>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
