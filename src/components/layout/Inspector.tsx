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
        "flex flex-col h-full",
        "w-[var(--inspector-width)] min-w-[var(--inspector-width)]",
        "bg-[hsl(var(--color-surface))]",
        "border-l border-[hsl(var(--color-border))]"
      )}
    >
      {/* Header */}
      <div className="flex items-center px-4 h-[var(--header-height)] border-b border-[hsl(var(--color-border))]">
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
