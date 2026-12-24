/* ============================================================
   Lumark — useExport
   Triggers the real Rust watermark batch and updates store.
   ============================================================ */
import { useCallback, useMemo } from "react";
import { useLumarkStore } from "./store";
import { processBatch, revealInOs } from "./tauri";
import { translate } from "./i18n";
import { describeError } from "./errors";
import { leavesMark } from "./looks";
import { tokensIn } from "./tokens";
import { undrawableCharacters, useEngineReady } from "./wasmEngine";
import type { ExportConfig, VisibleWatermarkConfig } from "./types";

export type ExportEligibility =
  | { ok: true }
  | { ok: false; reasonKey: string; reasonVars?: Record<string, string> };

export interface ExportPlan {
  /** Every image about to be exported, with the visible text it gets.
   *  The text is empty when the settings would draw nothing. */
  images: { name: string; markText: string }[];
  logoActive: boolean;
  hiddenMarkActive: boolean;
  output: Pick<ExportConfig, "outputDir" | "filenameRule" | "filenameCustom">;
  /** Characters of a text the engine cannot draw. */
  undrawable: (text: string) => string;
}

/** Pure check: can the user start an export right now, and if not, what
 *  is the first thing to fix? */
export function checkEligibility(plan: ExportPlan): ExportEligibility {
  if (plan.images.length === 0) return { ok: false, reasonKey: "export.needImages" };
  const texts = [...new Set(plan.images.map((image) => image.markText))];
  if (!plan.logoActive && !plan.hiddenMarkActive) {
    // One picture without a mark is as bad as all of them: it would go
    // out unprotected in a batch that looks complete.
    const unmarked = plan.images.filter((image) => !image.markText.trim());
    if (unmarked.length === plan.images.length)
      return { ok: false, reasonKey: "export.needWatermark" };
    if (unmarked.length > 0)
      return {
        ok: false,
        reasonKey: "export.unmarkedImage",
        reasonVars: { name: unmarked[0].name },
      };
  }
  // Never bake "{name}" or an empty box into somebody's pictures.
  const token = texts.flatMap(tokensIn)[0];
  if (token)
    return { ok: false, reasonKey: "export.fillToken", reasonVars: { token: `{${token}}` } };
  const characters = texts.map(plan.undrawable).find(Boolean);
  if (characters)
    return { ok: false, reasonKey: "export.cannotDraw", reasonVars: { characters } };
  const { outputDir, filenameRule, filenameCustom } = plan.output;
  const usesCustomName = filenameRule === "prefix_original" || filenameRule === "original_suffix";
  if (usesCustomName && /[/\\:*?"<>|\p{Cc}]/u.test(filenameCustom.trim()))
    return { ok: false, reasonKey: "export.badFilename" };
  if (!outputDir.trim())
    return { ok: false, reasonKey: "export.needFolder" };
  return { ok: true };
}

/**
 * Trim a long path for toast display so the message stays
 * readable in a corner card. Keeps the final folder name plus
 * up to one parent for context.
 */
function shortenFolder(p: string): string {
  if (!p) return p;
  const normalized = p.replace(/\\/g, "/").replace(/\/+$/, "");
  const parts = normalized.split("/");
  if (parts.length <= 2) return p;
  return `…/${parts.slice(-2).join("/")}`;
}

export function useExport() {
  const allImages = useLumarkStore((s) => s.images);
  const selectedPaths = useLumarkStore((s) => s.selectedPaths);
  const visibleConfig = useLumarkStore((s) => s.visibleConfig);
  const imageWatermarkConfig = useLumarkStore((s) => s.imageWatermarkConfig);
  const logoPath = useLumarkStore((s) => s.logoPath);
  const invisibleConfig = useLumarkStore((s) => s.invisibleConfig);
  const imageOverrides = useLumarkStore((s) => s.imageOverrides);
  const exportConfig = useLumarkStore((s) => s.exportConfig);
  const startExportRun = useLumarkStore((s) => s.startExportRun);
  const updateExportProgress = useLumarkStore((s) => s.updateExportProgress);
  const finishExportRun = useLumarkStore((s) => s.finishExportRun);
  const exportRun = useLumarkStore((s) => s.exportRun);
  const pushToast = useLumarkStore((s) => s.pushToast);
  const language = useLumarkStore((s) => s.settings.language);

  const engineReady = useEngineReady();

  const images = useMemo(
    () =>
      selectedPaths.size > 0
        ? allImages.filter((img) => selectedPaths.has(img.path))
        : allImages,
    [allImages, selectedPaths]
  );

  const activeLogo =
    imageWatermarkConfig.enabled && imageWatermarkConfig.opacity > 0 && logoPath
      ? logoPath
      : null;

  const eligibility = useMemo(
    () =>
      checkEligibility({
        images: images.map((img) => {
          const config = { ...visibleConfig, ...imageOverrides[img.path] };
          return { name: img.name, markText: leavesMark(config) ? config.visibleMarkText : "" };
        }),
        logoActive: activeLogo !== null,
        hiddenMarkActive:
          invisibleConfig.enabled &&
          invisibleConfig.mode === "embed" &&
          !!invisibleConfig.hiddenMarkText.trim(),
        output: exportConfig,
        undrawable: undrawableCharacters,
      }),
    // `engineReady` is a real input: undrawableCharacters() needs the engine.
    [images, imageOverrides, visibleConfig, activeLogo, invisibleConfig, exportConfig, engineReady]
  );

  const startExport = useCallback(async () => {
    if (!eligibility.ok || exportRun.active) return;
    const paths = images.map((img) => img.path);
    const outputDir = exportConfig.outputDir;
    const overrides: Record<string, VisibleWatermarkConfig> = {};
    for (const path of paths) {
      if (path in imageOverrides) {
        overrides[path] = { ...visibleConfig, ...imageOverrides[path] };
      }
    }
    startExportRun(paths.length);
    try {
      const results = await processBatch(
        paths,
        visibleConfig,
        overrides,
        imageWatermarkConfig,
        activeLogo,
        invisibleConfig,
        exportConfig,
        updateExportProgress
      );
      // Defensive: if the command returns no results for a non-empty
      // input batch, that's a silent backend failure — surface it
      // instead of letting the UI look successful with no output.
      if (paths.length > 0 && results.length === 0) {
        const msg =
          "Export command returned no results. Check the tauri dev terminal for [lumark] logs.";
        finishExportRun([], msg);
        pushToast({
          kind: "error",
          message: translate(language, "toast.exportFailed", { error: msg }),
        });
        return;
      }
      finishExportRun(results);
      const okCount = results.filter((r) => r.success).length;
      const total = results.length;
      if (okCount === total) {
        const folder = shortenFolder(outputDir);
        pushToast({
          kind: "success",
          message: translate(
            language,
            okCount === 1 ? "toast.exportOne" : "toast.exportMany",
            { count: okCount, folder }
          ),
          action: {
            label: translate(language, "toast.showInFolder"),
            onClick: () => {
              revealInOs(outputDir).catch(() => {
                // Already surfaced via the existing Output page UI
                // if it really matters; toast action failure is a
                // dead end the user can't act on.
              });
            },
          },
        });
      } else {
        pushToast({
          kind: "error",
          message: translate(language, "toast.exportPartial", {
            ok: okCount,
            total,
          }),
        });
      }
    } catch (err) {
      const msg = describeError(language, err);
      finishExportRun([], msg);
      pushToast({
        kind: "error",
        message: translate(language, "toast.exportFailed", { error: msg }),
      });
    }
  }, [
    eligibility.ok,
    exportRun.active,
    images,
    visibleConfig,
    imageWatermarkConfig,
    activeLogo,
    invisibleConfig,
    imageOverrides,
    exportConfig,
    startExportRun,
    updateExportProgress,
    finishExportRun,
    pushToast,
    language,
  ]);

  return { eligibility, startExport, exportRun };
}
