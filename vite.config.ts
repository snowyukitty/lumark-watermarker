import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// https://tauri.app/start/frontend/vite/
const host = process.env.TAURI_DEV_HOST;

// Bind to IPv4 127.0.0.1 explicitly: on Windows, Vite's default localhost
// binding can resolve to ::1 (IPv6) and fail with EACCES on ports that
// Hyper-V / Windows have reserved. Port 1993 lives outside the common
// excluded ranges (1356-1455, 1456-1555, …, 1880-1979). See README.
export default defineConfig(async () => ({
  plugins: [react(), tailwindcss()],

  clearScreen: false,
  server: {
    host: host || "127.0.0.1",
    port: 1993,
    strictPort: true,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1994,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
}));
