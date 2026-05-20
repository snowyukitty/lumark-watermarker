import React from "react";
import { STORE_KEY } from "../../lib/store";

interface AppErrorBoundaryState {
  error: Error | null;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[lumark] React render failed", error, info);
  }

  private resetPreferences = () => {
    localStorage.removeItem(STORE_KEY);
    window.location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "hsl(225 8% 8%)",
          color: "hsl(40 18% 94%)",
          fontFamily:
            "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif",
          padding: 24,
        }}
      >
        <div
          style={{
            width: "min(520px, 100%)",
            border: "1px solid hsl(225 6% 18%)",
            borderRadius: 14,
            background: "hsl(225 7% 11%)",
            padding: 24,
            boxShadow: "0 24px 60px hsl(0 0% 0% / 0.36)",
          }}
        >
          <p
            style={{
              margin: "0 0 8px",
              fontSize: 12,
              color: "hsl(40 6% 56%)",
            }}
          >
            Lumark runtime error
          </p>
          <h1 style={{ margin: "0 0 12px", fontSize: 20, fontWeight: 600 }}>
            The app recovered from a render crash
          </h1>
          <p
            style={{
              margin: "0 0 14px",
              color: "hsl(40 8% 70%)",
              fontSize: 13,
              lineHeight: 1.6,
            }}
          >
            Lumark hit a UI error instead of showing the workspace. This is
            usually caused by an old or corrupted local preference payload.
          </p>
          <pre
            style={{
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              margin: "0 0 16px",
              padding: 12,
              borderRadius: 8,
              background: "hsl(225 9% 6%)",
              color: "hsl(40 8% 70%)",
              fontSize: 11,
              lineHeight: 1.5,
            }}
          >
            {this.state.error.message}
          </pre>
          <button
            type="button"
            onClick={this.resetPreferences}
            style={{
              border: 0,
              borderRadius: 8,
              background: "hsl(40 22% 95%)",
              color: "hsl(225 18% 8%)",
              fontWeight: 600,
              fontSize: 12,
              padding: "9px 14px",
              cursor: "pointer",
            }}
          >
            Reset preferences and reload
          </button>
        </div>
      </div>
    );
  }
}
