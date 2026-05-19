import { useEffect } from "react";
import { useLumarkStore } from "./store";
import { loadImages, openImageDialog } from "./tauri";
import { useExport } from "./useExport";
import type { SidebarPanel } from "./types";

const PANEL_BY_KEY: Record<string, SidebarPanel> = {
  "1": "workspace",
  "2": "presets",
  "3": "output",
  "4": "settings",
};

function hasPrimaryModifier(event: KeyboardEvent): boolean {
  const platform =
    typeof navigator === "undefined" ? "" : navigator.platform ?? "";
  const isApple = /Mac|iPhone|iPad|iPod/i.test(platform);
  const primaryPressed = isApple ? event.metaKey : event.ctrlKey;
  return primaryPressed && !event.altKey && !event.shiftKey;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;

  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

export function useAppShortcuts() {
  const addImages = useLumarkStore((s) => s.addImages);
  const setSidebarPanel = useLumarkStore((s) => s.setSidebarPanel);
  const { eligibility, startExport, exportRun } = useExport();

  useEffect(() => {
    const openFiles = async () => {
      try {
        const paths = await openImageDialog();
        if (!paths || paths.length === 0) return;
        const items = await loadImages(paths);
        addImages(items);
        setSidebarPanel("workspace");
      } catch (err) {
        console.error("Failed to open files from shortcut:", err);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        isEditableTarget(event.target) ||
        !hasPrimaryModifier(event)
      ) {
        return;
      }

      const key = event.key.toLowerCase();

      if (key in PANEL_BY_KEY) {
        event.preventDefault();
        setSidebarPanel(PANEL_BY_KEY[key]);
        return;
      }

      if (key === ",") {
        event.preventDefault();
        setSidebarPanel("settings");
        return;
      }

      if (key === "o") {
        event.preventDefault();
        void openFiles();
        return;
      }

      if (key === "e") {
        event.preventDefault();
        if (eligibility.ok && !exportRun.active) {
          void startExport();
        } else {
          setSidebarPanel("output");
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    addImages,
    eligibility.ok,
    exportRun.active,
    setSidebarPanel,
    startExport,
  ]);
}
