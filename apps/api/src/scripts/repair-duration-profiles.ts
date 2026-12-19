import { prisma } from "../config/database";
import {
  COLD_START_BLEND_SAMPLE_LIMIT,
  COLD_START_INITIAL_SAMPLE_LIMIT,
} from "../modules/repair-planning/duration-learning";

function roundedEstimate(current: number, actual: number, alpha: number) {
  return Math.max(1, Math.round(current * (1 - alpha) + actual * alpha));
}

async function main() {
  const profiles = await prisma.repairTimeProfile.findMany({
    include: {
      updates: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
  });

  let repairedProfiles = 0;
  let repairedUpdates = 0;

  for (const profile of profiles) {
    const firstUpdate = profile.updates[0];
    if (!firstUpdate) continue;

    let estimate = firstUpdate.oldEstimateMinutes;
    let profileChanged = false;

    for (const update of profile.updates) {
      const alpha = Math.min(1, Math.max(0.01, profile.ewmaAlpha));
      let effectiveAlpha: number;
      let nextEstimate: number;

      if (update.algorithm === "COLD_START_INITIAL") {
        effectiveAlpha = 0;
        nextEstimate = estimate;
      } else if (update.algorithm === "COLD_START_BLEND") {
        const historyWeight =
          (update.sampleCountAfter - COLD_START_INITIAL_SAMPLE_LIMIT) /
          (COLD_START_BLEND_SAMPLE_LIMIT - COLD_START_INITIAL_SAMPLE_LIMIT);
        effectiveAlpha = alpha * Math.min(1, Math.max(0, historyWeight));
        nextEstimate = roundedEstimate(estimate, update.actualDurationMinutes, effectiveAlpha);
      } else if (update.algorithm === "EWMA") {
        effectiveAlpha = Math.min(1, Math.max(0.01, update.alphaUsed));
        nextEstimate = roundedEstimate(estimate, update.actualDurationMinutes, effectiveAlpha);
      } else if (update.algorithm === "OUTLIER_REJECTED") {
        effectiveAlpha = 0;
        nextEstimate = estimate;
      } else {
        estimate = update.newEstimateMinutes;
        continue;
      }

      const changed =
        update.oldEstimateMinutes !== estimate ||
        update.newEstimateMinutes !== nextEstimate ||
        Math.abs(update.alphaUsed - effectiveAlpha) > 0.000001;

      if (changed) {
        await prisma.repairTimeProfileUpdate.update({
          where: { id: update.id },
          data: {
            oldEstimateMinutes: estimate,
            newEstimateMinutes: nextEstimate,
            alphaUsed: effectiveAlpha,
          },
        });
        repairedUpdates += 1;
        profileChanged = true;
      }

      estimate = nextEstimate;
    }

    if (profile.currentEstimateMinutes !== estimate) {
      await prisma.repairTimeProfile.update({
        where: { id: profile.id },
        data: { currentEstimateMinutes: estimate },
      });
      profileChanged = true;
    }

    if (profileChanged) repairedProfiles += 1;
  }

  console.log("DURATION PROFILE REPAIR COMPLETED");
  console.log(`Profiles repaired: ${repairedProfiles}`);
  console.log(`Update rows repaired: ${repairedUpdates}`);
}

main()
  .catch((error) => {
    console.error("Duration profile repair failed.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
