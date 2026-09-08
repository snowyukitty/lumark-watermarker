import { useEffect } from "react";
import { create } from "zustand";
import { useLumarkStore } from "./store";
import { loadWatermarkImageBytes } from "./tauri";
import { ensureEngineReady, clearWasmWatermarkImage, setWasmWatermarkImage } from "./wasmEngine";

export const usePreviewAssets = create<{
  path: string;
  status: "empty" | "loading" | "ready" | "error";
  error: string | null;
  revision: number;
  reloadKey: number;
}>(() => ({ path: "", status: "empty", error: null, revision: 0, reloadKey: 0 }));

/** Own logo loading above page routing: switching pages cannot discard the asset. */
export function useLogoAsset() {
  const path = useLumarkStore((s) => s.logoPath);
  const reloadKey = usePreviewAssets((s) => s.reloadKey);
  useEffect(() => {
    let cancelled = false;
    usePreviewAssets.setState({ path, status: path ? "loading" : "empty", error: null });
    if (!path) {
      clearWasmWatermarkImage();
      usePreviewAssets.setState((s) => ({ revision: s.revision + 1 }));
      return;
    }
    (async () => {
      try {
        await ensureEngineReady();
        const asset = await loadWatermarkImageBytes(path);
        if (cancelled) return;
        setWasmWatermarkImage(new Uint8Array(asset.rgba), asset.width, asset.height,
          asset.originalWidth, asset.originalHeight);
        usePreviewAssets.setState((s) => ({ status: "ready", revision: s.revision + 1 }));
      } catch (error) {
        if (cancelled) return;
        clearWasmWatermarkImage();
        usePreviewAssets.setState((s) => ({
          status: "error", error: String(error), revision: s.revision + 1,
        }));
      }
    })();
    return () => { cancelled = true; };
  }, [path, reloadKey]);
}
