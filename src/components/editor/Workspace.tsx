import React, { useEffect, useCallback } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { convertFileSrc } from "@tauri-apps/api/core";
import { cn } from "../../lib/utils";
import { useLumarkStore } from "../../lib/store";
import { loadImages, openImageDialog } from "../../lib/tauri";
import { isSupportedImage, formatFileSize, formatDimensions } from "../../lib/utils";
import { Button } from "../ui/Button";
import { ImagePlus, Upload, Trash2, X } from "lucide-react";

export const Workspace: React.FC = () => {
  const images = useLumarkStore((s) => s.images);
  const selectedPath = useLumarkStore((s) => s.selectedImagePath);
  const addImages = useLumarkStore((s) => s.addImages);
  const removeImage = useLumarkStore((s) => s.removeImage);
  const clearImages = useLumarkStore((s) => s.clearImages);
  const selectImage = useLumarkStore((s) => s.selectImage);
  const isDragging = useLumarkStore((s) => s.isDragging);
  const setDragging = useLumarkStore((s) => s.setDragging);

  // --- Tauri native drag/drop (not HTML5) ---
  useEffect(() => {
    let unlisten: (() => void) | undefined;

    const setup = async () => {
      const webview = getCurrentWebview();
      unlisten = await webview.onDragDropEvent(async (event) => {
        if (event.payload.type === "over") {
          setDragging(true);
        } else if (event.payload.type === "drop") {
          setDragging(false);
          const paths = event.payload.paths.filter(isSupportedImage);
          if (paths.length > 0) {
            try {
              const items = await loadImages(paths);
              addImages(items);
            } catch (err) {
              console.error("Failed to load images:", err);
            }
          }
        } else if (event.payload.type === "leave") {
          setDragging(false);
        }
      });
    };

    setup();
    return () => unlisten?.();
  }, [addImages, setDragging]);

  // --- File picker ---
  const handleOpenFiles = useCallback(async () => {
    try {
      const paths = await openImageDialog();
      if (paths && paths.length > 0) {
        const items = await loadImages(paths);
        addImages(items);
      }
    } catch (err) {
      console.error("Failed to open files:", err);
    }
  }, [addImages]);

  // --- Empty state ---
  if (images.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8">
        {isDragging && (
          <div className="drag-overlay">
            <div className="flex flex-col items-center gap-3 animate-scale-in">
              <Upload size={48} className="text-[hsl(var(--color-brand))]" />
              <span className="text-lg font-semibold text-[hsl(var(--color-brand))]">
                Drop images here
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-col items-center gap-5 animate-fade-in">
          <div className="flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-indigo-500/10 to-violet-500/10">
            <ImagePlus
              size={36}
              className="text-[hsl(var(--color-brand))]"
              strokeWidth={1.5}
            />
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <h2 className="text-base font-semibold text-[hsl(var(--color-text))]">
              Add images to get started
            </h2>
            <p className="text-sm text-[hsl(var(--color-text-tertiary))] text-center max-w-[280px]">
              Drag and drop images here, or click below to browse.
              Supports PNG, JPG, and WebP.
            </p>
          </div>
          <Button variant="primary" size="lg" onClick={handleOpenFiles}>
            <Upload size={16} />
            Browse Files
          </Button>
        </div>
      </div>
    );
  }

  // --- Image list ---
  return (
    <div className="flex flex-col h-full">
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
      <div className="flex items-center justify-between px-3 py-2 border-b border-[hsl(var(--color-border))]">
        <span className="text-xs font-medium text-[hsl(var(--color-text-secondary))]">
          {images.length} image{images.length > 1 ? "s" : ""}
        </span>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={handleOpenFiles}>
            <ImagePlus size={14} />
            Add
          </Button>
          <Button variant="ghost" size="sm" onClick={clearImages}>
            <Trash2 size={14} />
          </Button>
        </div>
      </div>

      {/* Image thumbnails */}
      <div className="flex-1 overflow-y-auto p-2">
        <div className="flex flex-col gap-1">
          {images.map((img) => (
            <button
              key={img.path}
              onClick={() => selectImage(img.path)}
              className={cn(
                "flex items-center gap-2.5 w-full px-2 py-1.5 rounded-[var(--radius-md)]",
                "text-left transition-colors duration-[var(--transition-fast)]",
                "cursor-pointer group",
                selectedPath === img.path
                  ? "bg-[hsl(var(--color-brand-subtle))]"
                  : "hover:bg-[hsl(var(--color-surface-hover))]"
              )}
            >
              {/* Thumbnail */}
              <div className="w-10 h-10 rounded-[var(--radius-sm)] overflow-hidden bg-[hsl(var(--color-bg-tertiary))] shrink-0 checkerboard">
                <img
                  src={convertFileSrc(img.path)}
                  alt={img.name}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-[hsl(var(--color-text))] truncate">
                  {img.name}
                </p>
                <p className="text-[10px] text-[hsl(var(--color-text-tertiary))]">
                  {formatDimensions(img.width, img.height)} · {formatFileSize(img.size)}
                </p>
              </div>

              {/* Remove */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  removeImage(img.path);
                }}
                className="opacity-0 group-hover:opacity-100 p-1 rounded-[var(--radius-sm)] hover:bg-[hsl(var(--color-danger-subtle))] text-[hsl(var(--color-text-tertiary))] hover:text-[hsl(var(--color-danger))] transition-all"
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
