/* ============================================================
   Lumark — Utility Functions
   Class name merging (clsx + tailwind-merge)
   ============================================================ */
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format file size in human-readable form.
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

/**
 * Format image dimensions.
 */
export function formatDimensions(w: number, h: number): string {
  return `${w} × ${h}`;
}

/**
 * Get file extension from path.
 */
export function getFileExtension(path: string): string {
  return path.split(".").pop()?.toLowerCase() ?? "";
}

/**
 * Check if a file extension is a supported image format.
 */
export function isSupportedImage(path: string): boolean {
  const ext = getFileExtension(path);
  return ["png", "jpg", "jpeg", "webp"].includes(ext);
}
