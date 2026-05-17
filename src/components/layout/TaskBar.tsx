import React from "react";
import { cn } from "../../lib/utils";
import { useLumarkStore } from "../../lib/store";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { Play, ImageIcon } from "lucide-react";

export const TaskBar: React.FC = () => {
  const images = useLumarkStore((s) => s.images);
  const format = useLumarkStore((s) => s.exportConfig.format);
  const invisibleEnabled = useLumarkStore((s) => s.invisibleConfig.enabled);

  const imageCount = images.length;

  // If invisible mark enabled and format is not PNG, show warning
  const formatWarning = invisibleEnabled && format !== "png";

  return (
    <div
      className={cn(
        "flex items-center justify-between",
        "h-[var(--taskbar-height)] px-4",
        "bg-[hsl(var(--color-surface))]",
        "border-t border-[hsl(var(--color-border))]"
      )}
    >
      {/* Left: File info */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5 text-xs text-[hsl(var(--color-text-secondary))]">
          <ImageIcon size={14} />
          <span>
            {imageCount === 0
              ? "No images"
              : `${imageCount} image${imageCount > 1 ? "s" : ""}`}
          </span>
        </div>

        <Badge variant={format === "png" ? "brand" : "default"}>
          {format.toUpperCase()}
        </Badge>

        {format === "webp" && (
          <Badge variant="default">Lossless</Badge>
        )}

        {formatWarning && (
          <Badge variant="warning">
            Hidden mark → forced PNG
          </Badge>
        )}
      </div>

      {/* Right: Process button */}
      <Button
        variant="primary"
        size="md"
        disabled={true}
        title="Real export processing starts in Milestone B."
      >
        <Play size={14} />
        Export in Milestone B
      </Button>
    </div>
  );
};
