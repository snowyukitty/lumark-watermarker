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
    <div className="app-chrome relative flex h-screen w-screen overflow-hidden p-3 text-[hsl(var(--color-text))]">
      {/* Main area */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col gap-3">
        <div className="flex flex-1 min-h-0 gap-3">
        {/* Sidebar */}
        <Sidebar />

        {/* Center content — changes based on sidebar panel */}
        <main className="panel-card flex min-w-0 flex-1 overflow-hidden bg-[hsl(var(--color-surface)/0.62)]">
          {sidebarPanel === "workspace" && (
            <>
              {/* Image list (left strip when images loaded) */}
              {images.length > 0 && (
                <div className="w-[236px] min-w-[236px] border-r border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-surface-elevated)/0.66)]">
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
            <div className="flex flex-1 items-center justify-center p-8">
              <div className="panel-card max-w-sm p-6 text-center">
                <p className="section-label mb-3">Output</p>
                <h2 className="text-lg font-semibold text-[hsl(var(--color-text))]">
                  Export history arrives in Milestone B
                </h2>
                <p className="caption mt-2">
                  Lumark keeps export actions honest. Real visible watermark
                  processing has not started yet.
                </p>
              </div>
            </div>
          )}

          {sidebarPanel === "settings" && (
            <div className="flex-1 overflow-y-auto">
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
    </div>
  );
};
