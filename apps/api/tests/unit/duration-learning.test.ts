import assert from "node:assert/strict";
import test from "node:test";
import { calculateDurationLearning } from "../../src/modules/repair-planning/duration-learning";

const baseInput = {
  currentEstimateMinutes: 30,
  configuredAlpha: 0.2,
  actualDurationMinutes: 60,
  historicalAcceptedDurations: [] as number[],
};

test("first four accepted samples retain the protected current estimate", () => {
  for (let sampleCount = 0; sampleCount < 4; sampleCount += 1) {
    const result = calculateDurationLearning({ ...baseInput, sampleCount });
    assert.equal(result.algorithm, "COLD_START_INITIAL");
    assert.equal(result.newEstimateMinutes, 30);
    assert.equal(result.sampleCountAfter, sampleCount + 1);
    assert.equal(result.alphaUsed, 0);
  }
});

test("cold-start protection never rolls an existing learned estimate back to the initial value", () => {
  const result = calculateDurationLearning({
    ...baseInput,
    currentEstimateMinutes: 48,
    sampleCount: 4,
    historicalAcceptedDurations: [40, 45, 50, 55],
  });

  assert.equal(result.algorithm, "COLD_START_BLEND");
  assert.equal(result.newEstimateMinutes, 48);
  assert.ok(result.newEstimateMinutes >= 48);
});

test("samples five through ten gradually increase the effective EWMA alpha", () => {
  const result = calculateDurationLearning({
    ...baseInput,
    sampleCount: 4,
    historicalAcceptedDurations: [60, 60, 60, 60],
  });

  assert.equal(result.algorithm, "COLD_START_BLEND");
  assert.equal(result.newEstimateMinutes, 31);
  assert.equal(result.sampleCountAfter, 5);
  assert.ok(Math.abs(result.alphaUsed - 0.2 / 6) < 0.000001);
});

test("sample ten reaches the full EWMA estimate", () => {
  const result = calculateDurationLearning({
    ...baseInput,
    currentEstimateMinutes: 35,
    actualDurationMinutes: 45,
    sampleCount: 9,
    historicalAcceptedDurations: [35, 36, 37, 38, 39, 40, 41, 42, 43],
  });

  assert.equal(result.algorithm, "COLD_START_BLEND");
  assert.equal(result.newEstimateMinutes, 37);
  assert.equal(result.alphaUsed, 0.2);
});

test("established profiles use EWMA", () => {
  const result = calculateDurationLearning({
    ...baseInput,
    currentEstimateMinutes: 40,
    actualDurationMinutes: 50,
    sampleCount: 10,
    historicalAcceptedDurations: [40, 41, 39, 42, 38, 40, 41, 39, 42, 38],
  });

  assert.equal(result.algorithm, "EWMA");
  assert.equal(result.newEstimateMinutes, 42);
  assert.equal(result.sampleCountAfter, 11);
});

test("an extreme sample is recorded without changing an established profile", () => {
  const result = calculateDurationLearning({
    ...baseInput,
    currentEstimateMinutes: 31,
    actualDurationMinutes: 120,
    sampleCount: 5,
    historicalAcceptedDurations: [29, 30, 30, 31, 32],
  });

  assert.equal(result.accepted, false);
  assert.equal(result.algorithm, "OUTLIER_REJECTED");
  assert.equal(result.newEstimateMinutes, 31);
  assert.equal(result.sampleCountAfter, 5);
  assert.equal(result.alphaUsed, 0);
});

test("outlier filtering waits for five accepted historical samples", () => {
  const result = calculateDurationLearning({
    ...baseInput,
    actualDurationMinutes: 180,
    sampleCount: 4,
    historicalAcceptedDurations: [30, 30, 30, 30],
  });

  assert.equal(result.accepted, true);
  assert.equal(result.algorithm, "COLD_START_BLEND");
});
