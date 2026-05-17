import React from "react";
import { cn } from "../../lib/utils";
import { useLumarkStore } from "../../lib/store";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { ImageIcon, LockKeyhole, Play } from "lucide-react";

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
        "area-taskbar zone-surface flex h-[var(--taskbar-height)] min-w-0 items-center justify-between gap-3 px-4",
        "bg-[hsl(var(--color-surface-elevated)/0.78)]"
      )}
    >
      {/* Left: File info */}
      <div className="flex min-w-0 items-center gap-2">
        <div className="flex h-8 min-w-0 items-center gap-2 rounded-full bg-[hsl(var(--color-surface-muted)/0.72)] px-3 text-xs font-semibold text-[hsl(var(--color-text-secondary))]">
          <ImageIcon size={14} className="text-[hsl(var(--color-text-tertiary))]" />
          <span className="truncate">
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
            Hidden mark forces PNG
          </Badge>
        )}

        <span className="trust-chip hidden sm:inline-flex">
          <span className="trust-dot" />
          Local-only
        </span>
      </div>

      {/* Right: Process button */}
      <div className="flex shrink-0 items-center gap-3">
        <div className="hidden items-center gap-1.5 text-xs font-medium text-[hsl(var(--color-text-tertiary))] min-[1360px]:flex">
          <LockKeyhole size={13} />
          Export engine pending
        </div>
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
    </div>
  );
};
