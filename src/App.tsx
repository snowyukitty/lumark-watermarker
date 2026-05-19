import React from "react";
import { ThemeProvider } from "./components/layout/ThemeProvider";
import { AppShell } from "./components/layout/AppShell";
import { ToastViewport } from "./components/ui/Toast";

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AppShell />
      <ToastViewport />
    </ThemeProvider>
  );
};
