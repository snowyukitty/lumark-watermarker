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

export const AppShell: React.FC = () => {
  const sidebarPanel = useLumarkStore((s) => s.sidebarPanel);
  const images = useLumarkStore((s) => s.images);
  const hasImages = images.length > 0;
  const isEditor = sidebarPanel === "workspace" && hasImages;

  return (
    <div className="app-root app-chrome">
      <div
        className={cn(
          "app-grid",
          isEditor ? "app-grid-editor" : "app-grid-page"
        )}
      >
        <Sidebar />

        <main className="area-main zone-surface flex min-w-0 overflow-hidden">
          {sidebarPanel === "workspace" && (
            <>
              {hasImages ? (
                <>
                <div className="min-h-0 w-[188px] min-w-[188px] overflow-hidden border-r border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-surface-elevated)/0.5)] min-[1440px]:w-[212px] min-[1440px]:min-w-[212px]">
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
            <div className="desktop-scroll min-w-0 flex-1">
              <PresetList />
            </div>
          )}

          {sidebarPanel === "output" && (
            <div className="desktop-scroll min-w-0 flex-1">
              <OutputPage />
            </div>
          )}

          {sidebarPanel === "settings" && (
            <div className="desktop-scroll min-w-0 flex-1">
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
