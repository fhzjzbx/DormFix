import { prisma } from "../../config/database";

function rounded(value: number) {
  return Math.round(value * 10) / 10;
}

export async function getAnalyticsSummary() {
  const [requests, workOrders, profiles] = await Promise.all([
    prisma.maintenanceRequest.findMany({
      select: { status: true, createdAt: true, category: { select: { name: true } } },
    }),
    prisma.workOrder.findMany({ include: { repairType: { include: { category: true } } } }),
    prisma.repairTimeProfile.findMany({
      include: { repairType: { include: { category: true } } },
      orderBy: { sampleCount: "desc" },
    }),
  ]);
  const statusCounts: Record<string, number> = {};
  const categoryCounts: Record<string, number> = {};
  for (const order of workOrders) {
    statusCounts[order.status] = (statusCounts[order.status] ?? 0) + 1;
    const category = order.repairType.category.name;
    categoryCounts[category] = (categoryCounts[category] ?? 0) + 1;
  }
  const completed = workOrders.filter(
    (order) =>
      order.status === "CLOSED" &&
      order.actualRepairDurationMinutes != null &&
      order.actualRepairDurationMinutes > 0,
  );
  const closed = workOrders.filter((order) => order.status === "CLOSED");
  const avgActual = completed.length
    ? completed.reduce((sum, order) => sum + (order.actualRepairDurationMinutes ?? 0), 0) /
      completed.length
    : 0;
  const mae = completed.length
    ? completed.reduce(
        (sum, order) =>
          sum + Math.abs((order.actualRepairDurationMinutes ?? 0) - order.estimatedDurationMinutes),
        0,
      ) / completed.length
    : 0;
  const onTime = closed.filter(
    (order) =>
      order.closedAt &&
      order.targetCompletionAt &&
      order.closedAt.getTime() <= order.targetCompletionAt.getTime(),
  ).length;
  return {
    totals: {
      requests: requests.length,
      workOrders: workOrders.length,
      closed: closed.length,
      active: workOrders.filter((order) => !["CLOSED", "CANCELLED"].includes(order.status)).length,
    },
    quality: {
      sampleCount: completed.length,
      averageActualRepairMinutes: rounded(avgActual),
      meanAbsoluteEstimateErrorMinutes: rounded(mae),
      onTimeClosureRate: closed.length ? rounded((onTime / closed.length) * 100) : 0,
    },
    statusCounts,
    categoryCounts,
    learnedProfiles: profiles.map((profile) => ({
      repairType: profile.repairType.name,
      category: profile.repairType.category.name,
      initialEstimateMinutes: profile.initialEstimateMinutes,
      currentEstimateMinutes: profile.currentEstimateMinutes,
      sampleCount: profile.sampleCount,
    })),
  };
}
