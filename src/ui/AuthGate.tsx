import { useEffect, useState, type ReactNode } from "react";
import { canvasUnlocked } from "../auth";
import { captureLandingParams } from "../analytics";
import { AuthModal } from "./AuthModal";

export function AuthGate({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(canvasUnlocked);

  useEffect(() => {
    captureLandingParams();
  }, []);

  if (!open) return <AuthModal onSignedIn={() => setOpen(true)} />;
  return children;
}
