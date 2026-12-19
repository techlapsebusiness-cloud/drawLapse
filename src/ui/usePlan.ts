import { useSyncExternalStore } from "react";
import { isPro, planState, subscribePlan, type PlanState } from "../plan";

export function usePlan(): PlanState & { pro: boolean } {
  const state = useSyncExternalStore(subscribePlan, planState, planState);
  return { ...state, pro: isPro() };
}
