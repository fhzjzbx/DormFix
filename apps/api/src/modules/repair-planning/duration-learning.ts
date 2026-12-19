export const COLD_START_INITIAL_SAMPLE_LIMIT = 4;
export const COLD_START_BLEND_SAMPLE_LIMIT = 10;
export const OUTLIER_MINIMUM_HISTORY = 5;
export const OUTLIER_LOWER_RATIO = 0.5;
export const OUTLIER_UPPER_RATIO = 2;

export function median(values: number[]) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle] ?? null;
  const left = sorted[middle - 1];
  const right = sorted[middle];
  if (left === undefined || right === undefined) return null;
  return (left + right) / 2;
}

export interface DurationLearningInput {
  currentEstimateMinutes: number;
  sampleCount: number;
  configuredAlpha: number;
  actualDurationMinutes: number;
  historicalAcceptedDurations: number[];
}

export interface DurationLearningResult {
  accepted: boolean;
  algorithm: "COLD_START_INITIAL" | "COLD_START_BLEND" | "EWMA" | "OUTLIER_REJECTED";
  alphaUsed: number;
  newEstimateMinutes: number;
  sampleCountAfter: number;
  averageDurationMinutes: number | null;
  medianDurationMinutes: number | null;
}

export function calculateDurationLearning(input: DurationLearningInput): DurationLearningResult {
  const alpha = Math.min(1, Math.max(0.01, input.configuredAlpha));
  const historicalMedian = median(input.historicalAcceptedDurations);
  const isOutlier =
    input.historicalAcceptedDurations.length >= OUTLIER_MINIMUM_HISTORY &&
    historicalMedian !== null &&
    (input.actualDurationMinutes < historicalMedian * OUTLIER_LOWER_RATIO ||
      input.actualDurationMinutes > historicalMedian * OUTLIER_UPPER_RATIO);

  if (isOutlier) {
    return {
      accepted: false,
      algorithm: "OUTLIER_REJECTED",
      alphaUsed: 0,
      newEstimateMinutes: input.currentEstimateMinutes,
      sampleCountAfter: input.sampleCount,
      averageDurationMinutes:
        input.historicalAcceptedDurations.length === 0
          ? null
          : input.historicalAcceptedDurations.reduce((sum, value) => sum + value, 0) /
            input.historicalAcceptedDurations.length,
      medianDurationMinutes: historicalMedian,
    };
  }

  const acceptedDurations = [...input.historicalAcceptedDurations, input.actualDurationMinutes];
  const sampleCountAfter = input.sampleCount + 1;
  const ewmaEstimate = Math.max(
    1,
    Math.round(input.currentEstimateMinutes * (1 - alpha) + input.actualDurationMinutes * alpha),
  );

  let algorithm: DurationLearningResult["algorithm"] = "EWMA";
  let alphaUsed = alpha;
  let newEstimateMinutes = ewmaEstimate;

  if (sampleCountAfter <= COLD_START_INITIAL_SAMPLE_LIMIT) {
    algorithm = "COLD_START_INITIAL";
    alphaUsed = 0;
    newEstimateMinutes = input.currentEstimateMinutes;
  } else if (sampleCountAfter <= COLD_START_BLEND_SAMPLE_LIMIT) {
    algorithm = "COLD_START_BLEND";
    const historyWeight =
      (sampleCountAfter - COLD_START_INITIAL_SAMPLE_LIMIT) /
      (COLD_START_BLEND_SAMPLE_LIMIT - COLD_START_INITIAL_SAMPLE_LIMIT);
    alphaUsed = alpha * historyWeight;
    newEstimateMinutes = Math.max(
      1,
      Math.round(
        input.currentEstimateMinutes * (1 - alphaUsed) + input.actualDurationMinutes * alphaUsed,
      ),
    );
  }

  return {
    accepted: true,
    algorithm,
    alphaUsed,
    newEstimateMinutes,
    sampleCountAfter,
    averageDurationMinutes:
      acceptedDurations.reduce((sum, value) => sum + value, 0) / acceptedDurations.length,
    medianDurationMinutes: median(acceptedDurations),
  };
}
