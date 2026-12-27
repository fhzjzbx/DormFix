import { dayRangeInTimeZone } from "../utils/time-zone";
import { env } from "../config/env";
import { Router } from "express";
import { randomUUID } from "node:crypto";
import { prisma } from "../config/database";
import { authMiddleware } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { getActor } from "../types/auth";
import { HttpError } from "../utils/http-error";
import { reserveRequiredParts } from "./dispatch/dispatch.service";
import type { Prisma } from "../generated/prisma/client";

export const inventoryRouter = Router();
const admin = requireRole("HOUSING_ADMIN", "SYSTEM_ADMIN");
const worker = requireRole("MAINTENANCE_WORKER");
inventoryRouter.use(authMiddleware);
function fail(message: string): never {
  throw new HttpError(400, "INVENTORY_INPUT", message);
}
function field(value: unknown, max = 100) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    fail("请完整填写配件信息并检查文字长度。");
  return value.trim();
}
function amount(value: unknown) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 100000)
    fail("数量应为 1 至 100000 的整数。");
  return value;
}
type Tx = Prisma.TransactionClient;
async function lockOrder(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM "WorkOrder" WHERE id = ${id} FOR UPDATE`;
  const order = await tx.workOrder.findUnique({
    where: { id },
    include: {
      assignments: { where: { status: "ACTIVE" }, include: { workerProfile: true } },
      repairType: { include: { category: true } },
      room: { include: { floor: true } },
      publicArea: true,
    },
  });
  if (
    !order ||
    !["ASSIGNED", "SCHEDULED", "IN_PROGRESS", "WAITING_FOR_PARTS"].includes(order.status)
  )
    fail("仅已派工、已排期、维修中或等待配件的任务可申请追加配件。");
  return order;
}
const requestInclude = { workOrder: { select: { workOrderNo: true, title: true } } } as const;
inventoryRouter.get("/mine/:id", worker, async (req, res) => {
  const requesterId = getActor(req).id,
    workOrderId = field(req.params.id);
  const [requests, parts] = await Promise.all([
    prisma.partRequest.findMany({
      where: { workOrderId, requesterId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.part.findMany({
      where: { active: true },
      select: { id: true, name: true, unit: true },
      orderBy: { name: "asc" },
    }),
  ]);
  res.json({ requests, parts });
});
inventoryRouter.post("/request", worker, async (req, res) => {
  const actor = getActor(req),
    b = req.body ?? {},
    workOrderId = field(b.workOrderId),
    quantity = amount(b.quantity),
    reason = field(b.reason, 300);
  await prisma.$transaction(async (tx) => {
    const order = await lockOrder(tx, workOrderId);
    if (order.assignments[0]?.workerProfile.userId !== actor.id)
      throw new HttpError(403, "NOT_ASSIGNED", "只能申请本人当前工单的配件。");
    const part = b.partId
      ? await tx.part.findFirst({ where: { id: field(b.partId), active: true } })
      : null;
    if (b.partId && !part) fail("配件已停用。");
    const name = part?.name ?? field(b.name, 60),
      unit = part?.unit ?? field(b.unit, 8);
    if (await tx.partRequest.count({ where: { workOrderId, name, status: "PENDING" } }))
      fail("该配件已有待审批申请。");
    const item = await tx.partRequest.create({
      data: { workOrderId, requesterId: actor.id, name, unit, quantity, reason, partId: part?.id },
    });
    const users = await tx.user.findMany({
      where: { role: { in: ["HOUSING_ADMIN", "SYSTEM_ADMIN"] }, status: "ACTIVE" },
      select: { id: true, role: true },
    });
    await tx.notification.createMany({
      data: users.map((u) => ({
        recipientId: u.id,
        type: "SYSTEM" as const,
        title: "追加配件待审批",
        body: order.workOrderNo + " · " + name + " × " + quantity + unit,
        route:
          u.role === "SYSTEM_ADMIN"
            ? "/system/inventory?view=requests"
            : "/admin/inventory?view=requests",
      })),
    });
    await tx.auditEvent.create({
      data: {
        actorId: actor.id,
        action: "PART_REQUESTED",
        entityType: "PartRequest",
        entityId: item.id,
        afterData: { workOrderId, name, quantity },
      },
    });
  });
  res.sendStatus(204);
});
async function recordStock(tx: Tx, actorId: string, stockId: string, delta: number, note: string) {
  await tx.auditEvent.create({
    data: {
      actorId,
      action: delta > 0 ? "STOCK_IN" : "STOCK_OUT",
      entityType: "InventoryStock",
      entityId: stockId,
      afterData: { delta, note },
    },
  });
}
inventoryRouter.post("/adjust", admin, async (req, res) => {
  const actor = getActor(req),
    b = req.body ?? {},
    stockId = field(b.stockId),
    note = field(b.note, 200);
  if (!["IN", "OUT"].includes(b.direction)) fail("请选择出入库方向。");
  const delta = amount(b.quantity) * (b.direction === "IN" ? 1 : -1);
  await prisma.$transaction(async (tx) => {
    const stock = await tx.inventoryStock.findUnique({ where: { id: stockId } });
    if (!stock || stock.quantityOnHand + delta < stock.quantityReserved)
      fail("可用库存不足，不能扣减已预留的配件。");
    const result = await tx.inventoryStock.updateMany({
      where: {
        id: stockId,
        quantityReserved: stock.quantityReserved,
        quantityOnHand: stock.quantityOnHand,
      },
      data: { quantityOnHand: { increment: delta } },
    });
    if (!result.count) fail("库存已变化，请刷新。");
    await recordStock(tx, actor.id, stockId, delta, note);
  });
  res.sendStatus(204);
});
inventoryRouter.post("/withdraw", worker, async (req, res) => {
  const actor = getActor(req),
    id = field(req.body?.id);
  await prisma.$transaction(async (tx) => {
    const r = await tx.partRequest.updateMany({
      where: { id, status: "PENDING", requesterId: actor.id },
      data: { status: "WITHDRAWN", reviewedAt: new Date(), decision: "申请人撤回" },
    });
    if (!r.count) fail("该申请已处理或已撤回。");
    await tx.auditEvent.create({
      data: {
        actorId: actor.id,
        action: "PART_WITHDRAWN",
        entityType: "PartRequest",
        entityId: id,
      },
    });
  });
  res.sendStatus(204);
});
inventoryRouter.post("/register", admin, async (req, res) => {
  const b = req.body ?? {},
    actor = getActor(req),
    name = field(b.name, 60),
    unit = field(b.unit, 8),
    category = field(b.category),
    inventoryLocationId = field(b.locationId),
    quantity = amount(b.quantity);
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${name}))`;
    const existing = await tx.part.findFirst({ where: { name, category, unit } });
    if (
      existing &&
      (!existing.active ||
        (await tx.inventoryStock.findFirst({
          where: { partId: existing.id, inventoryLocationId },
        })))
    )
      fail("此仓已有同规格库存，请使用补货功能。");
    if (
      !(await tx.repairCategory.findFirst({ where: { code: category, active: true } })) ||
      !(await tx.inventoryLocation.findFirst({ where: { id: inventoryLocationId, active: true } }))
    )
      fail("请选择有效类别和仓库。");
    const stock = await tx.inventoryStock.create({
      data: {
        part: existing
          ? { connect: { id: existing.id } }
          : { create: { name, unit, category, code: "LOCAL-" + randomUUID() } },
        inventoryLocation: { connect: { id: inventoryLocationId } },
        quantityOnHand: quantity,
        reorderLevel: Math.ceil(quantity / 5),
      },
    });
    await recordStock(tx, actor.id, stock.id, quantity, "新增配件入库");
  });
  res.sendStatus(204);
});
inventoryRouter.post("/review", admin, async (req, res) => {
  const b = req.body ?? {},
    actor = getActor(req),
    id = field(b.id);
  if (typeof b.approve !== "boolean") fail("请选择审批结果。");
  await prisma.$transaction(async (tx) => {
    const item = await tx.partRequest.findUnique({ where: { id } });
    if (!item || item.status !== "PENDING") fail("该申请已处理或不存在。");
    const { workOrderId, quantity } = item;
    const order = await lockOrder(tx, workOrderId);
    let partId = item.partId;
    let split = "";
    if (b.approve) {
      if (order.assignments[0]?.workerProfile.userId !== item.requesterId)
        fail("派工已变更，请驳回原申请。");
      const part = await tx.part.findFirst({
        where: { id: partId ?? field(b.partId), active: true },
      });
      if (!part || part.unit !== item.unit || part.name !== item.name)
        fail("请先登记配件，或选择单位一致的配件。");
      partId = part.id;
      const reserved = await reserveRequiredParts(
        tx,
        workOrderId,
        order.room?.floor.dormitoryId ?? order.publicArea?.dormitoryId ?? null,
        [{ partId, quantityRequired: quantity, required: true }],
        true,
      );
      const warehouses = await tx.inventoryStock.findMany({
        where: { id: { in: reserved.map((r) => r.stockId) } },
        include: { inventoryLocation: true },
      });
      split = reserved
        .map(
          (r) =>
            warehouses.find((s) => s.id === r.stockId)?.inventoryLocation.name + " × " + r.quantity,
        )
        .join("、");
      await tx.workOrderPartRequirement.upsert({
        where: { workOrderId_partId: { workOrderId, partId } },
        create: { partId, workOrderId, quantityRequired: quantity },
        update: { quantityRequired: { increment: quantity }, required: true },
      });
      await tx.workOrder.update({
        where: { id: workOrderId },
        data: { version: { increment: 1 } },
      });
    }
    const status = b.approve ? "APPROVED" : "REJECTED",
      decision = b.approve
        ? "已预留 " + quantity + item.unit + "（" + split + "）"
        : field(b.note, 200);
    const claimed = await tx.partRequest.updateMany({
      where: { id, status: "PENDING" },
      data: { status, partId, decision, reviewerId: actor.id, reviewedAt: new Date() },
    });
    if (!claimed.count) fail("其他管理员已处理该申请。");
    await tx.auditEvent.create({
      data: {
        actorId: actor.id,
        action: b.approve ? "PART_APPROVED" : "PART_REJECTED",
        entityType: "PartRequest",
        entityId: id,
        afterData: { workOrderId, partId, quantity, decision },
      },
    });
    await tx.notification.create({
      data: {
        recipientId: item.requesterId,
        type: "REPAIR_UPDATE",
        title: b.approve ? "追加配件已批准" : "追加配件未通过",
        body: order.workOrderNo + " · " + item.name + " · " + decision,
        route: "/worker/tasks/" + workOrderId,
      },
    });
  });
  res.sendStatus(204);
});
inventoryRouter.get("/alerts", admin, async (_req, res) => {
  const rows = await prisma.inventoryStock.findMany({
    where: { part: { active: true }, inventoryLocation: { active: true } },
    select: { quantityOnHand: true, quantityReserved: true, reorderLevel: true },
  });
  res.json({
    pendingCount: await prisma.partRequest.count({ where: { status: "PENDING" } }),
    low: rows.filter((s) => s.quantityOnHand - s.quantityReserved <= s.reorderLevel).length,
  });
});
inventoryRouter.get("/", admin, async (req, res) => {
  const page = Math.min(100000, Math.max(1, Math.floor(Number(req.query?.page) || 1))),
    offset = (page - 1) * 25;
  const mode = req.query?.view;
  const [stocks, categories, locations, pendingCount] = await Promise.all([
    prisma.inventoryStock.findMany({
      where: { part: { active: true }, inventoryLocation: { active: true } },
      include: { part: true, inventoryLocation: true },
      orderBy: [{ part: { name: "asc" } }, { id: "asc" }],
    }),
    prisma.repairCategory.findMany({ where: { active: true }, select: { code: true, name: true } }),
    prisma.inventoryLocation.findMany({
      where: { active: true },
      select: { id: true, name: true },
    }),
    prisma.partRequest.count({ where: { status: "PENDING" } }),
  ]);
  let requests: unknown[] = [],
    events: unknown[] = [],
    usage: unknown[] = [],
    more = false;
  if (mode === "requests") {
    const rows = await prisma.partRequest.findMany({
      include: requestInclude,
      orderBy: [
        { reviewedAt: { sort: "desc", nulls: "first" } },
        { createdAt: "desc" },
        { id: "desc" },
      ],
      skip: offset,
      take: 26,
    });
    const users = await prisma.user.findMany({
      where: { id: { in: rows.map((r) => r.requesterId) } },
      select: { displayName: true, id: true },
    });
    requests = rows
      .slice(0, 25)
      .map((r) => ({ ...r, applicant: users.find((u) => u.id === r.requesterId)?.displayName }));
    more = rows.length > 25;
  }
  if (mode === "ledger" || mode === "stats") {
    const stats = mode === "stats";
    const rows = await prisma.$queryRaw<unknown[]>`WITH flows AS (
SELECT a.id,a."entityId" stock,a."createdAt" AS date,(a."afterData"->>'delta')::int AS delta,concat(a."afterData"->>'note',' · ',coalesce(u."displayName",'系统')) AS note FROM "AuditEvent" a LEFT JOIN "User" u ON u.id=a."actorId" WHERE a.action IN ('STOCK_IN','STOCK_OUT','STOCK_OPEN')
UNION ALL
SELECT c.id,c."stockId",c."consumedAt",-c.quantity,concat('维修领用 · ',w."workOrderNo") FROM "PartConsumption" c JOIN "RepairRecord" r ON r.id=c."repairRecordId" JOIN "WorkOrder" w ON w.id=r."workOrderId")
 , daily AS (
SELECT stock, date_trunc('day',date AT TIME ZONE 'UTC' AT TIME ZONE ${env.businessTimeZone}) AT TIME ZONE ${env.businessTimeZone} AS day_start, SUM(delta)::int AS delta
FROM flows WHERE ${stats} AND date >= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')-interval '8 days'
GROUP BY stock,2)
SELECT stock,date,delta,note FROM (
SELECT stock,day_start AS date,delta,'' AS note,'' AS id FROM daily
UNION ALL SELECT stock,date AT TIME ZONE 'UTC',delta,note,id FROM flows WHERE NOT ${stats}
) page ORDER BY date DESC,id DESC LIMIT ${stats ? null : 26} OFFSET ${stats ? 0 : offset}`;
    events = stats ? rows : rows.slice(0, 25);
    more = !stats && rows.length > 25;
    if (stats) {
      const groups = await prisma.partConsumption.groupBy({
        by: ["partId"],
        _sum: { quantity: true },
      });
      const parts = await prisma.part.findMany({
        where: { id: { in: groups.map((g) => g.partId) } },
      });
      usage = groups.map((g) => ({
        quantity: g._sum.quantity,
        part: parts.find((p) => p.id === g.partId),
      }));
    }
  }
  const openings = await prisma.auditEvent.groupBy({
    by: ["entityId"],
    where: { action: { in: ["STOCK_OPEN", "STOCK_IN"] }, entityType: "InventoryStock" },
    _min: { createdAt: true },
  });
  res.json({
    stocks: stocks.map((s) => ({
      ...s,
      opening: openings.find((a) => a.entityId === s.id)?._min.createdAt ?? s.createdAt,
    })),
    requests,
    usage,
    events,
    more,
    pendingCount,
    todayStart: dayRangeInTimeZone(new Date(), env.businessTimeZone).start,
    categories,
    locations,
  });
});
