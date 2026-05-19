import React, { useEffect, useRef } from "react";
import { Check, AlertCircle, Info, X } from "lucide-react";
import { useLumarkStore, type Toast } from "../../lib/store";
import { cn } from "../../lib/utils";
import { useT } from "../../lib/i18n";

/**
 * Global toast viewport.
 *
 * Mount once near the top of the app (after AppShell). Subscribes
 * to `store.toasts` and renders the stack in the bottom-right
 * corner. Each toast auto-dismisses after its configured duration
 * (success/info: 5 s default, error: 8 s default; 0 = sticky).
 *
 * Designed to match the calm-ink visual language: hairline
 * border, surface-2 background, subtle ease-in entrance. No
 * sound, no shake, no flashing — the user already chose to do
 * the action; the toast is acknowledgement, not interruption.
 */
export const ToastViewport: React.FC = () => {
  const toasts = useLumarkStore((s) => s.toasts);

  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed bottom-5 right-5 z-50 flex max-w-[420px] flex-col items-end gap-2"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} />
      ))}
    </div>
  );
};

const ToastCard: React.FC<{ toast: Toast }> = ({ toast }) => {
  const dismiss = useLumarkStore((s) => s.dismissToast);
  const t = useT();
  const dismissedRef = useRef(false);

  // Auto-dismiss timer.
  useEffect(() => {
    const ms =
      toast.durationMs ??
      (toast.kind === "error" ? 8000 : 5000);
    if (ms === 0) return; // sticky
    const handle = window.setTimeout(() => {
      if (!dismissedRef.current) dismiss(toast.id);
    }, ms);
    return () => window.clearTimeout(handle);
  }, [toast.id, toast.kind, toast.durationMs, dismiss]);

  const Icon =
    toast.kind === "success"
      ? Check
      : toast.kind === "error"
        ? AlertCircle
        : Info;
  const iconTone =
    toast.kind === "success"
      ? "text-[hsl(var(--color-positive))]"
      : toast.kind === "error"
        ? "text-[hsl(var(--color-warning,0_70%_50%))]"
        : "text-[hsl(var(--color-text-3))]";

  return (
    <div
      role={toast.kind === "error" ? "alert" : "status"}
      className={cn(
        "anim-toast-in pointer-events-auto flex min-w-[260px] max-w-[420px] items-start gap-3",
        "rounded-[var(--r-3)] border border-[hsl(var(--color-hairline))]",
        "bg-[hsl(var(--color-surface))] px-3.5 py-3",
        "shadow-[var(--depth-3)]"
      )}
    >
      <div
        className={cn(
          "mt-[2px] flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
          "bg-[hsl(var(--color-surface-2))]",
          iconTone
        )}
      >
        <Icon size={12} strokeWidth={2.4} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="break-words text-[12.5px] leading-[1.5] text-[hsl(var(--color-text))]">
          {toast.message}
        </p>
        {toast.action && (
          <button
            type="button"
            onClick={() => {
              toast.action!.onClick();
              dismissedRef.current = true;
              dismiss(toast.id);
            }}
            className={cn(
              "self-start rounded-[var(--r-1)] text-[11.5px] font-medium",
              "text-[hsl(var(--color-text-2))] underline-offset-2",
              "transition-colors hover:text-[hsl(var(--color-text))] hover:underline",
              "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[hsl(var(--color-focus))]"
            )}
          >
            {toast.action.label}
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => {
          dismissedRef.current = true;
          dismiss(toast.id);
        }}
        aria-label={t("toast.dismiss")}
        className={cn(
          "ml-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-[var(--r-1)]",
          "text-[hsl(var(--color-text-4))] transition-colors",
          "hover:bg-[hsl(var(--color-surface-2))] hover:text-[hsl(var(--color-text-2))]",
          "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[hsl(var(--color-focus))]"
        )}
      >
        <X size={11} strokeWidth={2.2} />
      </button>
    </div>
  );
};
