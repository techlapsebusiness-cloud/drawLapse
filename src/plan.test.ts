import assert from "node:assert/strict";
import test from "node:test";
import { planIsPro, type PlanDoc } from "./planModel.ts";

const doc = (patch: Partial<PlanDoc>): PlanDoc => ({
  plan: "pro",
  status: "active",
  currentPeriodEnd: Date.now() + 86_400_000,
  razorpaySubscriptionId: "sub_1",
  ...patch,
});

test("signed out or a missing doc is free", () => {
  assert.equal(planIsPro(null), false);
  assert.equal(planIsPro(doc({ plan: "free" })), false);
});

test("past_due and cancelled stay pro until the period ends", () => {
  assert.equal(planIsPro(doc({ status: "past_due" })), true);
  assert.equal(planIsPro(doc({ status: "cancelled" })), true);
  assert.equal(planIsPro(doc({ status: "past_due", currentPeriodEnd: Date.now() - 1 })), false);
  assert.equal(planIsPro(doc({ status: "cancelled", currentPeriodEnd: Date.now() - 1 })), false);
});
