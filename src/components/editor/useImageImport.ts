import { useCallback, useEffect } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useLumarkStore } from "../../lib/store";
import { loadImages, openImageDialog } from "../../lib/tauri";
import { isSupportedImage } from "../../lib/utils";

export function useImageImport(enableDrop = false) {
  const addImages = useLumarkStore((s) => s.addImages);
  const setDragging = useLumarkStore((s) => s.setDragging);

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
              const items = await loadImages(paths);
              if (mounted) addImages(items);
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
  }, [addImages, enableDrop, setDragging]);

  const openFiles = useCallback(async () => {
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

  return { openFiles };
}
