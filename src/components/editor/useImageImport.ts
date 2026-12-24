import { useCallback, useEffect } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useLumarkStore } from "../../lib/store";
import { loadImages, openImageDialog } from "../../lib/tauri";
import { describeError } from "../../lib/errors";
import { translate } from "../../lib/i18n";

/** Render the trailing filename of an absolute path. Cross-platform
 *  — Windows uses `\\`, POSIX uses `/`, drag-drop may produce either. */
function basename(p: string): string {
  const idx = Math.max(p.lastIndexOf("\\"), p.lastIndexOf("/"));
  return idx >= 0 ? p.slice(idx + 1) : p;
}

/** Imports can overlap, and a large one may finish after a later small
 *  one. For each picture this remembers the latest import that was
 *  used, so an earlier one cannot bring back an outdated preview. */
const usedImports = new Map<string, number>();
let importCount = 0;

export function useImageImport(enableDrop = false) {
  const addImages = useLumarkStore((s) => s.addImages);
  const setDragging = useLumarkStore((s) => s.setDragging);
  const setImportProgress = useLumarkStore((s) => s.setImportProgress);
  const pushToast = useLumarkStore((s) => s.pushToast);
  const language = useLumarkStore((s) => s.settings.language);

  /** Load `paths` into the workspace. Every way of adding images goes
   *  through here, so progress and problems are always shown. Returns
   *  the paths that loaded. */
  const importPaths = useCallback(
    async (paths: string[]): Promise<string[]> => {
      if (paths.length === 0) return [];
      const number = ++importCount;
      setImportProgress({ current: 0, total: paths.length });
      try {
        const { items, skipped } = await loadImages(paths, setImportProgress);
        const current = items.filter((item) => number > (usedImports.get(item.path) ?? 0));
        for (const item of current) usedImports.set(item.path, number);
        addImages(current);
        if (skipped.length > 0) {
          const name = basename(skipped[0].path);
          pushToast({
            kind: "error",
            message:
              skipped.length === 1
                ? translate(language, "toast.loadSkippedOne", {
                    name,
                    reason: describeError(language, skipped[0].reason),
                  })
                : translate(language, "toast.loadSkippedMany", {
                    count: skipped.length,
                    first: name,
                  }),
          });
        } else if (items.length === 0) {
          pushToast({ kind: "info", message: translate(language, "toast.loadNothing") });
        }
        return items.map((item) => item.path);
      } catch (err) {
        pushToast({
          kind: "error",
          message: translate(language, "toast.loadFailed", {
            error: describeError(language, err),
          }),
        });
        return [];
      } finally {
        setImportProgress(null);
      }
    },
    [addImages, language, pushToast, setImportProgress]
  );

  useEffect(() => {
    if (!enableDrop) return;

    let unlisten: (() => void) | undefined;
    let mounted = true;
    (async () => {
      try {
        const stop = await getCurrentWebview().onDragDropEvent(({ payload }) => {
          if (payload.type === "over") {
            setDragging(true);
          } else if (payload.type === "leave") {
            setDragging(false);
          } else if (payload.type === "drop") {
            setDragging(false);
            void importPaths(payload.paths);
          }
        });
        // The component may be gone by the time the listener exists.
        if (mounted) unlisten = stop;
        else stop();
      } catch (err) {
        console.warn("Tauri drag/drop is unavailable in this environment:", err);
      }
    })();

    return () => {
      mounted = false;
      unlisten?.();
    };
  }, [enableDrop, importPaths, setDragging]);

  const openFiles = useCallback(async () => {
    await importPaths((await openImageDialog().catch(() => null)) ?? []);
  }, [importPaths]);

  return { openFiles, importPaths };
}
