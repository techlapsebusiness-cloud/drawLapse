export type PlanName = "free" | "pro";
export type PlanStatus = "active" | "past_due" | "cancelled";

export type PlanDoc = {
  plan: PlanName;
  status: PlanStatus;
  currentPeriodEnd: number | null;
  razorpaySubscriptionId: string | null;
};

/** Pro stays on through past_due and a cancelled period, until currentPeriodEnd. */
export function planIsPro(doc: PlanDoc | null, now = Date.now()): boolean {
  if (!doc || doc.plan !== "pro") return false;
  if (doc.currentPeriodEnd !== null && doc.currentPeriodEnd <= now) return false;
  return doc.status === "active" || doc.status === "past_due" || doc.status === "cancelled";
}
