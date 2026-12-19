import { collection, doc, getFirestore, onSnapshot, orderBy, query, type Timestamp } from "firebase/firestore";
import { currentUser, subscribeAuth } from "./auth";
import { initFirebase } from "./firebase";
import { planIsPro, type PlanDoc } from "./planModel";

export type { PlanDoc, PlanName, PlanStatus } from "./planModel";
export { planIsPro } from "./planModel";

export type PlanState = {
  ready: boolean;
  signedIn: boolean;
  activating: boolean;
  doc: PlanDoc | null;
};

const FREE: PlanDoc = { plan: "free", status: "active", currentPeriodEnd: null, razorpaySubscriptionId: null };

let state: PlanState = { ready: false, signedIn: false, activating: false, doc: null };
const listeners = new Set<() => void>();
let stopDoc: (() => void) | null = null;
let started = false;

function emit(): void {
  for (const listener of listeners) listener();
}

function setState(next: PlanState): void {
  state = next;
  emit();
}

function millis(value: unknown): number | null {
  if (value && typeof value === "object" && "toMillis" in value && typeof (value as Timestamp).toMillis === "function") {
    return (value as Timestamp).toMillis();
  }
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readDoc(data: Record<string, unknown> | undefined): PlanDoc | null {
  if (!data) return null;
  const plan = data.plan === "pro" ? "pro" : "free";
  const status = data.status === "past_due" || data.status === "cancelled" ? data.status : "active";
  return {
    plan,
    status,
    currentPeriodEnd: millis(data.currentPeriodEnd),
    razorpaySubscriptionId: typeof data.razorpaySubscriptionId === "string" ? data.razorpaySubscriptionId : null,
  };
}

export function currentPlan(): PlanDoc {
  return state.doc ?? FREE;
}

export function planState(): PlanState {
  return state;
}

export function isPro(now = Date.now()): boolean {
  return planIsPro(state.doc, now);
}

export function subscribePlan(listener: () => void): () => void {
  listeners.add(listener);
  startPlan();
  return () => listeners.delete(listener);
}

export function setActivating(activating: boolean): void {
  if (state.activating === activating) return;
  setState({ ...state, activating });
}

function watchUser(uid: string | null): void {
  stopDoc?.();
  stopDoc = null;
  if (!uid) {
    setState({ ready: true, signedIn: false, activating: false, doc: null });
    return;
  }
  const ref = doc(getFirestore(initFirebase()), "users", uid);
  stopDoc = onSnapshot(
    ref,
    (snap) => {
      const next = snap.exists() ? readDoc(snap.data() as Record<string, unknown>) : null;
      const activating = state.activating && !planIsPro(next);
      setState({ ready: true, signedIn: true, activating, doc: next });
    },
    () => {
      setState({ ready: true, signedIn: true, activating: false, doc: null });
    },
  );
}

export type PaymentRow = {
  id: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: number | null;
};

export function watchPayments(uid: string, onRows: (rows: PaymentRow[]) => void): () => void {
  const q = query(collection(getFirestore(initFirebase()), "users", uid, "payments"), orderBy("createdAt", "desc"));
  return onSnapshot(
    q,
    (snap) => {
      onRows(
        snap.docs.map((row) => {
          const data = row.data();
          return {
            id: row.id,
            amount: typeof data.amount === "number" ? data.amount : 0,
            currency: typeof data.currency === "string" ? data.currency : "INR",
            status: typeof data.status === "string" ? data.status : "",
            createdAt: millis(data.createdAt),
          };
        }),
      );
    },
    () => onRows([]),
  );
}

export function startPlan(): void {
  if (started) return;
  started = true;
  subscribeAuth((user) => watchUser(user?.uid ?? null));
  const user = currentUser();
  if (user) watchUser(user.uid);
  else setState({ ...state, ready: true });
}
