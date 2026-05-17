import React from "react";
import { cn } from "../../lib/utils";
import { useLumarkStore } from "../../lib/store";
import { Tabs } from "../ui/Tabs";
import { VisibleWatermarkPanel } from "../watermark/VisibleWatermarkPanel";
import { InvisibleWatermarkPanel } from "../watermark/InvisibleWatermarkPanel";
import { ExportPanel } from "../export/ExportPanel";
import type { InspectorTab } from "../../lib/types";
import { Type, Eye, Download } from "lucide-react";

const TAB_ITEMS = [
  { id: "visible" as const, label: "Visible", icon: <Type size={12} /> },
  { id: "invisible" as const, label: "Hidden", icon: <Eye size={12} /> },
  { id: "export" as const, label: "Export", icon: <Download size={12} /> },
];

export const Inspector: React.FC = () => {
  const activeTab = useLumarkStore((s) => s.inspectorTab);
  const setTab = useLumarkStore((s) => s.setInspectorTab);

  return (
    <aside
      className={cn(
        "flex h-full flex-col",
        "w-[var(--inspector-width)] min-w-[var(--inspector-width)]",
        "rounded-[var(--radius-xl)] border border-[hsl(var(--color-border-subtle))]",
        "bg-[hsl(var(--color-inspector)/0.82)] shadow-[var(--shadow-md)] backdrop-blur-xl"
      )}
    >
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[hsl(var(--color-border-subtle))] px-4 py-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="section-label">Inspector</p>
            <h2 className="mt-1 text-[15px] font-semibold text-[hsl(var(--color-text))]">
              Watermark controls
            </h2>
          </div>
        </div>
        <Tabs
          items={TAB_ITEMS}
          activeId={activeTab}
          onChange={(id) => setTab(id as InspectorTab)}
          className="w-full"
        />
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === "visible" && <VisibleWatermarkPanel />}
        {activeTab === "invisible" && <InvisibleWatermarkPanel />}
        {activeTab === "export" && <ExportPanel />}
      </div>
    </aside>
  );
};
