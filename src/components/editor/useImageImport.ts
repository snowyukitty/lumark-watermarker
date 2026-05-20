import { useCallback, useEffect } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useLumarkStore } from "../../lib/store";
import { loadImages, openImageDialog, type SkippedFile } from "../../lib/tauri";
import { translate } from "../../lib/i18n";
import { isSupportedImage } from "../../lib/utils";

/** Render the trailing filename of an absolute path. Cross-platform
 *  — Windows uses `\\`, POSIX uses `/`, drag-drop may produce either. */
function basename(p: string): string {
  const idx = Math.max(p.lastIndexOf("\\"), p.lastIndexOf("/"));
  return idx >= 0 ? p.slice(idx + 1) : p;
}

export function useImageImport(enableDrop = false) {
  const addImages = useLumarkStore((s) => s.addImages);
  const setDragging = useLumarkStore((s) => s.setDragging);
  const pushToast = useLumarkStore((s) => s.pushToast);
  const language = useLumarkStore((s) => s.settings.language);

  /** Push a toast summarising files that didn't make it through
   *  `load_images`. Always uses the latest language at call time. */
  const reportSkipped = useCallback(
    (skipped: SkippedFile[]) => {
      if (skipped.length === 0) return;
      const first = basename(skipped[0].path);
      const message =
        skipped.length === 1
          ? translate(language, "toast.loadSkippedOne", {
              name: first,
              reason: skipped[0].reason,
            })
          : translate(language, "toast.loadSkippedMany", {
              count: skipped.length,
              first,
            });
      pushToast({ kind: "error", message });
    },
    [pushToast, language]
  );

  useEffect(() => {
    if (!enableDrop) return;

    let unlisten: (() => void) | undefined;
    let mounted = true;

    const setup = async () => {
      try {
        const webview = getCurrentWebview();
        unlisten = await webview.onDragDropEvent(async (event) => {
          if (event.payload.type === "over") {
            setDragging(true);
            return;
          }

          if (event.payload.type === "leave") {
            setDragging(false);
            return;
          }

          if (event.payload.type === "drop") {
            setDragging(false);
            const paths = event.payload.paths.filter(isSupportedImage);
            if (paths.length === 0) return;

            try {
              const result = await loadImages(paths);
              if (!mounted) return;
              addImages(result.items);
              reportSkipped(result.skipped);
            } catch (err) {
              console.error("Failed to load dropped images:", err);
            }
          }
        });
      } catch (err) {
        console.warn("Tauri drag/drop is unavailable in this environment:", err);
      }
    };

    setup();
    return () => {
      mounted = false;
      unlisten?.();
    };
  }, [addImages, enableDrop, setDragging, reportSkipped]);

  const openFiles = useCallback(async () => {
    try {
      const paths = await openImageDialog();
      if (paths && paths.length > 0) {
        const result = await loadImages(paths);
        addImages(result.items);
        reportSkipped(result.skipped);
      }
    } catch (err) {
      console.error("Failed to open files:", err);
    }
  }, [addImages, reportSkipped]);

  /**
   * Reopen a set of paths from the persisted Recent list. Returns the
   * paths that failed to load so the caller can prune them from the
   * persisted list (file deleted / moved since last session).
   */
  const reopenPaths = useCallback(
    async (paths: string[]): Promise<string[]> => {
      const supported = paths.filter(isSupportedImage);
      if (supported.length === 0) return paths;
      try {
        const result = await loadImages(supported);
        addImages(result.items);
        reportSkipped(result.skipped);
        const loaded = new Set(result.items.map((it) => it.path));
        return paths.filter((p) => !loaded.has(p));
      } catch (err) {
        console.error("Failed to reopen recent images:", err);
        return paths;
      }
    },
    [addImages, reportSkipped]
  );

  return { openFiles, reopenPaths };
}
