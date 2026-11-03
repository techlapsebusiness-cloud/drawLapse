import { useEffect, useState, type ReactNode } from "react";
import { subscribeAuth, syncSession } from "../auth";
import { apiBase } from "../api";
import { captureLandingParams } from "../analytics";
import { AuthModal } from "./AuthModal";

function devBypass(): boolean {
  if (!import.meta.env.DEV) return false;
  try {
    return sessionStorage.getItem("ic-canvas-open") === "1";
  } catch {
    return false;
  }
}

export function AuthGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(devBypass);
  const [open, setOpen] = useState(devBypass);
  const [error, setError] = useState("");

  useEffect(() => {
    captureLandingParams();
    if (devBypass()) return;
    return subscribeAuth((user) => {
      if (!user) {
        setOpen(false);
        setReady(true);
        return;
      }
      const run = async (): Promise<void> => {
        try {
          if (apiBase()) await syncSession(user);
          setOpen(true);
          setError("");
        } catch (err) {
          setOpen(false);
          setError(err instanceof Error ? err.message : "Could not open your account.");
        } finally {
          setReady(true);
        }
      };
      void run();
    });
  }, []);

  if (!ready) {
    return (
      <div
        style={{
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          background: "#1a1916",
          color: "#a39e93",
          font: "14px/1.5 ui-sans-serif, system-ui, sans-serif",
        }}
      >
        Opening drawLapse…
      </div>
    );
  }

  if (!open) return <AuthModal error={error} />;
  return children;
}
