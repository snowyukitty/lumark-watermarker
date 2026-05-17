import React from "react";
import { cn } from "../../lib/utils";
import { useLumarkStore } from "../../lib/store";
import { Sidebar } from "./Sidebar";
import { Inspector } from "./Inspector";
import { TaskBar } from "./TaskBar";
import { Workspace } from "../editor/Workspace";
import { PreviewCanvas } from "../editor/PreviewCanvas";
import { PresetList } from "../presets/PresetList";
import { SettingsPanel } from "../settings/SettingsPanel";

export const AppShell: React.FC = () => {
  const sidebarPanel = useLumarkStore((s) => s.sidebarPanel);
  const images = useLumarkStore((s) => s.images);

  return (
    <div className="app-root app-chrome">
      <div
        className={cn(
          "app-grid",
          sidebarPanel === "workspace" ? "app-grid-workspace" : "app-grid-main"
        )}
      >
        <Sidebar />

        <main className="area-main zone-surface flex min-w-0 overflow-hidden">
          {sidebarPanel === "workspace" && (
            <>
              {images.length > 0 && (
                <div className="min-h-0 w-[188px] min-w-[188px] overflow-hidden border-r border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-surface-elevated)/0.5)] min-[1440px]:w-[212px] min-[1440px]:min-w-[212px]">
                  <Workspace />
                </div>
              )}

              {images.length > 0 ? (
                <PreviewCanvas />
              ) : (
                <Workspace />
              )}
            </>
          )}

          {sidebarPanel === "presets" && (
            <div className="desktop-scroll min-w-0 flex-1">
              <PresetList />
            </div>
          )}

          {sidebarPanel === "output" && (
            <div className="flex min-w-0 flex-1 items-center justify-center p-5 min-[1440px]:p-8">
              <div className="section-card max-w-[420px] p-6 text-center shadow-[var(--shadow-md)]">
                <p className="section-label mb-3">Output queue</p>
                <h2 className="text-xl font-semibold tracking-tight text-[hsl(var(--color-text))]">
                  Export history arrives in Milestone B
                </h2>
                <p className="caption mt-3">
                  Lumark keeps export actions honest. Real visible watermark
                  processing has not started yet.
                </p>
              </div>
            </div>
          )}

          {sidebarPanel === "settings" && (
            <div className="desktop-scroll min-w-0 flex-1">
              <SettingsPanel />
            </div>
          )}
        </main>

        {sidebarPanel === "workspace" && <Inspector />}
        <TaskBar />
      </div>
    </div>
  );
};
