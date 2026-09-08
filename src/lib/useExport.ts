import { useShallow } from "zustand/react/shallow";
import { useLumarkStore } from "./store";
import { processBatch, revealInOs } from "./tauri";
import { translate } from "./i18n";
import { checkEligibility } from "./exportEligibility";
import { effectiveFormat, runExportQueue } from "./exportQueue";
import type { ExportSnapshot } from "./exportQueue";

function selectedImages(state: Pick<ReturnType<typeof useLumarkStore.getState>, "images" | "selectedPaths">) {
  return state.selectedPaths.size
    ? state.images.filter((image) => state.selectedPaths.has(image.path)) : state.images;
}

async function exportImages(retry = false) {
  const state = useLumarkStore.getState();
  if (state.exportRun.active) return;
  const images = selectedImages(state);
  if (!retry && !checkEligibility(images, state.visibleConfig, state.imageOverrides,
    state.imageWatermarkConfig.enabled && !!state.logoPath.trim(),
    !!(state.invisibleConfig.enabled && state.invisibleConfig.mode === "embed" && state.invisibleConfig.hiddenMarkText.trim()),
    state.exportConfig.outputDir).ok) return;
  const original = retry ? state.exportSnapshot : structuredClone({
    items: images.map((image) => ({ path: image.path, config: { ...state.visibleConfig, ...state.imageOverrides[image.path] } })),
    imageWatermarkConfig: state.imageWatermarkConfig,
    logoPath: state.logoPath,
    invisibleConfig: state.invisibleConfig,
    exportConfig: state.exportConfig,
  } satisfies ExportSnapshot);
  if (!original) return;
  const failedPaths = new Set(state.exportRun.results.filter((r) => !r.success).map((r) => r.sourcePath));
  const snapshot = { ...original, items: retry ? original.items.filter((item) => failedPaths.has(item.path)) : original.items };
  if (!snapshot.items.length) return;
  const ledger = retry ? [...state.exportRun.results] : [];
  useLumarkStore.setState({ exportSnapshot: original, cancelRequested: false,
    exportRun: { active: true, error: null, results: ledger,
      progress: { current: 0, total: snapshot.items.length, lastPath: "", lastOk: true } } });
  const t = (key: string, vars?: Record<string, string | number>) => translate(state.settings.language, key, vars);
  try {
    await runExportQueue(snapshot, (item) => processBatch([item.path], item.config,
      snapshot.imageWatermarkConfig, snapshot.imageWatermarkConfig.enabled ? snapshot.logoPath : null,
      snapshot.invisibleConfig, snapshot.exportConfig),
      () => useLumarkStore.getState().cancelRequested,
      (result, processed) => {
        const index = ledger.findIndex((r) => r.sourcePath === result.sourcePath);
        if (index >= 0) ledger[index] = result; else ledger.push(result);
        useLumarkStore.setState({ exportRun: { active: true, error: null, results: [...ledger],
          progress: { current: processed, total: snapshot.items.length, lastPath: result.sourcePath, lastOk: result.success } } });
      }, t("export.cancelled"));
    useLumarkStore.getState().finishExportRun(ledger);
    const count = ledger.filter((r) => r.success).length;
    const cancelled = ledger.some((r) => r.cancelled);
    state.pushToast({
      kind: cancelled ? "info" : count === ledger.length ? "success" : "error",
      message: cancelled ? t("export.cancelled") : t("export.summary", { ok: count, total: ledger.length }),
      ...(count > 0 ? { action: { label: t("toast.showInFolder"), onClick: () => {
        revealInOs(snapshot.exportConfig.outputDir).catch((error) => state.pushToast({ kind: "error", message: String(error) }));
      } } } : {}),
    });
  } catch (error) {
    // Even an unexpected controller failure retains the completed ledger.
    useLumarkStore.getState().finishExportRun(ledger, String(error));
    state.pushToast({ kind: "error", message: t("toast.exportFailed", { error: String(error) }) });
  }
}

export function useExport() {
  const state = useLumarkStore(useShallow((s) => ({ images: s.images, selectedPaths: s.selectedPaths,
    visibleConfig: s.visibleConfig, imageOverrides: s.imageOverrides, imageWatermarkConfig: s.imageWatermarkConfig,
    logoPath: s.logoPath, invisibleConfig: s.invisibleConfig, exportConfig: s.exportConfig,
    exportRun: s.exportRun, exportSnapshot: s.exportSnapshot, cancelRequested: s.cancelRequested })));
  const images = selectedImages(state);
  const hiddenActive = !!(state.invisibleConfig.enabled && state.invisibleConfig.mode === "embed" && state.invisibleConfig.hiddenMarkText.trim());
  const eligibility = checkEligibility(images, state.visibleConfig, state.imageOverrides,
    state.imageWatermarkConfig.enabled && !!state.logoPath.trim(), hiddenActive, state.exportConfig.outputDir);
  return {
    images, eligibility, exportRun: state.exportRun,
    effectiveFormat: effectiveFormat(state.exportConfig, state.invisibleConfig),
    runFormat: state.exportSnapshot ? effectiveFormat(state.exportSnapshot.exportConfig, state.exportSnapshot.invisibleConfig) : effectiveFormat(state.exportConfig, state.invisibleConfig),
    startExport: () => exportImages(),
    retryFailed: () => exportImages(true),
    canRetry: !!state.exportSnapshot && state.exportRun.results.some((r) => !r.success),
    cancelExport: () => useLumarkStore.setState({ cancelRequested: true }),
    cancelRequested: state.cancelRequested,
  };
}
