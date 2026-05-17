import React from "react";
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
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[hsl(var(--color-bg))]">
      {/* Main area */}
      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        <Sidebar />

        {/* Center content — changes based on sidebar panel */}
        <main className="flex-1 flex min-w-0">
          {sidebarPanel === "workspace" && (
            <>
              {/* Image list (left strip when images loaded) */}
              {images.length > 0 && (
                <div className="w-[220px] min-w-[220px] border-r border-[hsl(var(--color-border))] bg-[hsl(var(--color-surface))]">
                  <Workspace />
                </div>
              )}

              {/* Preview canvas or empty workspace */}
              {images.length > 0 ? (
                <PreviewCanvas />
              ) : (
                <Workspace />
              )}
            </>
          )}

          {sidebarPanel === "presets" && (
            <div className="flex-1 overflow-y-auto">
              <PresetList />
            </div>
          )}

          {sidebarPanel === "output" && (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center text-[hsl(var(--color-text-tertiary))]">
                <p className="text-sm">Output history will appear here</p>
                <p className="text-xs mt-1">Process images to see results</p>
              </div>
            </div>
          )}

          {sidebarPanel === "settings" && (
            <div className="flex-1 overflow-y-auto max-w-xl">
              <SettingsPanel />
            </div>
          )}
        </main>

        {/* Inspector (only in workspace mode) */}
        {sidebarPanel === "workspace" && <Inspector />}
      </div>

      {/* TaskBar */}
      <TaskBar />
    </div>
  );
};
