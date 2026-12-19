import { useEffect, useState, type ReactNode } from "react";
import { subscribeAuth, syncSession } from "../auth";
import { apiBase } from "../api";
import { captureLandingParams } from "../analytics";

/** Local canvases open signed out. Sign-in is only required to upgrade. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    captureLandingParams();
    return subscribeAuth((user) => {
      if (!user) {
        setReady(true);
        return;
      }
      const run = async (): Promise<void> => {
        try {
          if (apiBase()) await syncSession(user);
        } catch {
          /* the dashboard still opens; upgrade can retry the session */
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

  return children;
}
