export const SCORE_WEIGHTS = {
  skill: 0.4,
  availability: 0.25,
  workload: 0.2,
  location: 0.1,
  partsReadiness: 0.05,
} as const;

export type DispatchFactors = Record<keyof typeof SCORE_WEIGHTS, number>;
export function scoreDispatch(f: DispatchFactors, w: DispatchFactors = SCORE_WEIGHTS) {
  const total =
    f.skill * w.skill +
    f.availability * w.availability +
    f.workload * w.workload +
    f.location * w.location +
    f.partsReadiness * w.partsReadiness;
  return Math.round(total * 100) / 100;
}
