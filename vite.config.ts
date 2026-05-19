import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// https://tauri.app/start/frontend/vite/
const host = process.env.TAURI_DEV_HOST;

// Bind to IPv4 127.0.0.1 explicitly: on Windows, Vite's default localhost
// binding can resolve to ::1 (IPv6) and fail with EACCES on ports that
// Hyper-V / Windows have reserved. Port 19993 preserves the Lumark
// "1993" meaning while sitting well outside the low excluded ranges
// Windows tends to allocate (which on some boxes have grown up to
// 2048+ and swallowed the original 1993). See README.
export default defineConfig(async () => ({
  plugins: [react(), tailwindcss()],

  clearScreen: false,
  server: {
    host: host || "127.0.0.1",
    port: 19993,
    strictPort: true,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 19994,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
}));
