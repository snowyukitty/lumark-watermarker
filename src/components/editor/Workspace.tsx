import React, { useEffect, useCallback } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { convertFileSrc } from "@tauri-apps/api/core";
import { cn } from "../../lib/utils";
import { useLumarkStore } from "../../lib/store";
import { loadImages, openImageDialog } from "../../lib/tauri";
import { isSupportedImage, formatFileSize, formatDimensions } from "../../lib/utils";
import { Button } from "../ui/Button";
import {
  Eye,
  ImagePlus,
  Layers,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";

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
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden p-4 min-[1440px]:p-6">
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

        <div className="flex w-full flex-col items-center gap-3 animate-fade-in min-[1440px]:gap-4">
          <div className="workspace-hero-card section-card overflow-hidden text-center shadow-[var(--shadow-lg)]">
            <div className="workspace-hero-body border-b border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-surface-muted)/0.32)] px-5 py-7 min-[1440px]:px-7 min-[1440px]:py-8">
              <div className="workspace-hero-icon mx-auto flex h-14 w-14 items-center justify-center rounded-[18px] bg-gradient-to-br from-[hsl(var(--color-brand-subtle))] via-[hsl(var(--color-surface-elevated))] to-[hsl(var(--color-surface-muted))] shadow-[var(--shadow-md)]">
                <ImagePlus
                  size={25}
                  className="text-[hsl(var(--color-brand))]"
                  strokeWidth={1.7}
                />
              </div>
              <div className="mt-5 flex flex-col items-center gap-2">
                <p className="text-xs font-semibold text-[hsl(var(--color-text-tertiary))]">
                  Private workbench
                </p>
                <h2 className="text-balance max-w-[520px] text-[24px] font-semibold leading-tight tracking-tight text-[hsl(var(--color-text))]">
                  Drop images into your private workbench
                </h2>
                <p className="max-w-[460px] text-sm leading-6 text-[hsl(var(--color-text-secondary))]">
                  Add PNG, JPG, or WebP files. Lumark stores local paths and
                  metadata only, then previews the visible watermark on-device.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 px-5 py-4 min-[1440px]:px-6 min-[1440px]:py-5">
              <Button variant="primary" size="lg" onClick={handleOpenFiles}>
                <Upload size={16} />
                Browse Files
              </Button>
              <span className="trust-chip">
                <span className="trust-dot" />
                No upload
              </span>
            </div>
          </div>

          <div className="workspace-helper-grid">
            {[
              {
                icon: <Eye size={15} />,
                title: "Surface mark",
                text: "CSS preview for visible text.",
              },
              {
                icon: <ShieldCheck size={15} />,
                title: "Hidden mark beta",
                text: "Separate experimental field.",
              },
              {
                icon: <Layers size={15} />,
                title: "Purpose presets",
                text: "Tokens fill both mark types.",
              },
            ].map((item) => (
              <div key={item.title} className="section-card-muted min-w-0 p-3">
                <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[hsl(var(--color-text-secondary))]">
                  <span className="shrink-0 text-[hsl(var(--color-brand))]">
                    {item.icon}
                  </span>
                  <span className="truncate">{item.title}</span>
                </div>
                <p className="text-clamp-2 mt-1.5 text-[11px] leading-relaxed text-[hsl(var(--color-text-tertiary))]">
                  {item.text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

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
          <Button variant="ghost" size="sm" onClick={handleOpenFiles} className="px-2">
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
