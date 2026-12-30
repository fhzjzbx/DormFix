import type { Prisma } from "../../generated/prisma/client";
import { HttpError } from "../../utils/http-error";
import { calculateDurationLearning } from "./duration-learning";

export async function updateRepairTimeProfileFromVerifiedWorkOrder(
  transaction: Prisma.TransactionClient,
  params: {
    workOrderId: string;
    repairTypeId: string;
    actualDurationMinutes: number;
    workerReportedMinutes?: number | null;
    verifiedAt: Date;
  },
) {
  if (!Number.isInteger(params.actualDurationMinutes) || params.actualDurationMinutes <= 0) {
    throw new HttpError(
      409,
      "VALID_REPAIR_DURATION_REQUIRED",
      "A positive actual repair duration is required before the duration profile can learn from a WorkOrder.",
    );
  }

  const existingUpdate = await transaction.repairTimeProfileUpdate.findUnique({
    where: { sourceWorkOrderId: params.workOrderId },
  });
  if (existingUpdate) {
    throw new HttpError(
      409,
      "REPAIR_TIME_SAMPLE_ALREADY_APPLIED",
      "This WorkOrder has already contributed to the repair-duration profile.",
    );
  }

  const profile = await transaction.repairTimeProfile.findUnique({
    where: { repairTypeId: params.repairTypeId },
  });
  if (!profile) {
    throw new HttpError(
      409,
      "REPAIR_TIME_PROFILE_REQUIRED",
      "The WorkOrder repair type does not have a RepairTimeProfile.",
    );
  }

  const oldEstimate = profile.currentEstimateMinutes;
  const historicalSamples = await transaction.repairTimeProfileUpdate.findMany({
    where: {
      profileId: profile.id,
      algorithm: { not: "OUTLIER_REJECTED" },
    },
    select: { learningMinutes: true, actualDurationMinutes: true },
  });
  const learningMinutes =
    params.workerReportedMinutes == null
      ? params.actualDurationMinutes
      : Math.round((7 * params.workerReportedMinutes + 3 * params.actualDurationMinutes) / 10);
  const learning = calculateDurationLearning({
    currentEstimateMinutes: profile.currentEstimateMinutes,
    sampleCount: profile.sampleCount,
    configuredAlpha: profile.ewmaAlpha,
    actualDurationMinutes: learningMinutes,
    historicalAcceptedDurations: historicalSamples.map(
      (sample) => sample.learningMinutes ?? sample.actualDurationMinutes,
    ),
  });

  const profileUpdated = await transaction.repairTimeProfile.updateMany({
    where: {
      id: profile.id,
      sampleCount: profile.sampleCount,
      currentEstimateMinutes: profile.currentEstimateMinutes,
    },
    data: {
      currentEstimateMinutes: learning.newEstimateMinutes,
      sampleCount: learning.sampleCountAfter,
      averageDurationMinutes: learning.averageDurationMinutes,
      medianDurationMinutes: learning.medianDurationMinutes,
      lastUpdatedAt: params.verifiedAt,
    },
  });
  if (profileUpdated.count !== 1) {
    throw new HttpError(
      409,
      "REPAIR_TIME_PROFILE_CONFLICT",
      "The repair-duration profile changed concurrently. Refresh and retry verification.",
    );
  }

  const update = await transaction.repairTimeProfileUpdate.create({
    data: {
      profileId: profile.id,
      sourceWorkOrderId: params.workOrderId,
      learningMinutes,
      oldEstimateMinutes: oldEstimate,
      actualDurationMinutes: params.actualDurationMinutes,
      newEstimateMinutes: learning.newEstimateMinutes,
      sampleCountAfter: learning.sampleCountAfter,
      algorithm: learning.algorithm,
      alphaUsed: learning.alphaUsed,
      createdAt: params.verifiedAt,
    },
  });

  const updatedProfile = await transaction.repairTimeProfile.findUnique({
    where: { id: profile.id },
  });
  if (!updatedProfile) {
    throw new HttpError(
      500,
      "REPAIR_TIME_PROFILE_MISSING",
      "The updated repair-duration profile could not be read.",
    );
  }

  return { update, profile: updatedProfile };
}
