import {
  GoogleAuthProvider,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from "firebase/auth";
import { createSession } from "./api";
import { initFirebase } from "./firebase";
import { persistServerLicense } from "./license";

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });

function auth() {
  return getAuth(initFirebase());
}

export function currentUser(): User | null {
  return auth().currentUser;
}

export async function getIdToken(): Promise<string | null> {
  const user = auth().currentUser;
  if (!user) return null;
  return user.getIdToken();
}

export async function syncSession(user: User): Promise<void> {
  const token = await user.getIdToken();
  const session = await createSession(token);
  persistServerLicense({
    ...session.license,
    email: session.user.email,
    name: session.user.name,
  });
}

export async function signInWithGoogle(): Promise<void> {
  const firebaseAuth = auth();
  try {
    const result = await signInWithPopup(firebaseAuth, provider);
    await syncSession(result.user);
  } catch (err) {
    const code = (err as { code?: string }).code ?? "";
    if (code === "auth/popup-blocked" || code === "auth/cancelled-popup-request") {
      await signInWithRedirect(firebaseAuth, provider);
      return;
    }
    throw err;
  }
}

export async function signOutUser(): Promise<void> {
  persistServerLicense(null);
  await signOut(auth());
}

export function subscribeAuth(listener: (user: User | null) => void): () => void {
  const firebaseAuth = auth();
  void getRedirectResult(firebaseAuth)
    .then(async (result) => {
      if (result?.user) await syncSession(result.user);
    })
    .catch(() => {
      /* AuthGate shows the error on explicit click */
    });
  return onAuthStateChanged(firebaseAuth, listener);
}
