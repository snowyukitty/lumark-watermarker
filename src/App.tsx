import React from "react";
import { ThemeProvider } from "./components/layout/ThemeProvider";
import { AppShell } from "./components/layout/AppShell";
import { ToastViewport } from "./components/ui/Toast";
import { useLogoAsset } from "./lib/previewAssets";

export const App: React.FC = () => {
  useLogoAsset();
  return (
    <ThemeProvider>
      <AppShell />
      <ToastViewport />
    </ThemeProvider>
  );
};
