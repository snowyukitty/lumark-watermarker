import React from "react";
import { cn } from "../../lib/utils";
import { useLumarkStore } from "../../lib/store";
import { Sidebar } from "./Sidebar";
import { Inspector } from "./Inspector";
import { TaskBar } from "./TaskBar";
import { EmptyWorkbench } from "../editor/EmptyWorkbench";
import { Workspace } from "../editor/Workspace";
import { PreviewCanvas } from "../editor/PreviewCanvas";
import { PresetList } from "../presets/PresetList";
import { SettingsPanel } from "../settings/SettingsPanel";
import { OutputPage } from "../export/OutputPage";
import { useAppShortcuts } from "../../lib/useAppShortcuts";

export const AppShell: React.FC = () => {
  useAppShortcuts();

  const sidebarPanel = useLumarkStore((s) => s.sidebarPanel);
  const images = useLumarkStore((s) => s.images);
  const stripCollapsed = useLumarkStore((s) => s.stripCollapsed);
  const hasImages = images.length > 0;
  const isEditor = sidebarPanel === "workspace" && hasImages;

  return (
    <div className="app-root">
      <div
        className={cn(
          "app-grid",
          isEditor ? "app-grid-editor" : "app-grid-page"
        )}
      >
        <Sidebar />

        <main className="area-main region region-canvas flex min-w-0 overflow-hidden divide-l">
          {sidebarPanel === "workspace" && (
            <>
              {hasImages ? (
                <>
                  <div
                    className={cn(
                      "region-sunken flex min-h-0 divide-r overflow-hidden transition-[width,min-width] duration-[var(--t-fast)]",
                      stripCollapsed
                        ? "w-[52px] min-w-[52px]"
                        : "w-[252px] min-w-[252px] min-[1440px]:w-[284px] min-[1440px]:min-w-[284px]"
                    )}
                  >
                    <Workspace />
                  </div>
                  <PreviewCanvas />
                </>
              ) : (
                <EmptyWorkbench />
              )}
            </>
          )}

          {sidebarPanel === "presets" && (
            <div key="presets" className="region scroll-y min-w-0 flex-1 anim-page-enter">
              <PresetList />
            </div>
          )}

          {sidebarPanel === "output" && (
            <div key="output" className="region scroll-y min-w-0 flex-1 anim-page-enter">
              <OutputPage />
            </div>
          )}

          {sidebarPanel === "settings" && (
            <div key="settings" className="region scroll-y min-w-0 flex-1 anim-page-enter">
              <SettingsPanel />
            </div>
          )}
        </main>

        {isEditor && <Inspector />}
        {isEditor && <TaskBar />}
      </div>
    </div>
  );
};
