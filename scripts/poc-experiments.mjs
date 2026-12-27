import { scoreDispatch, SCORE_WEIGHTS } from "../apps/api/src/modules/dispatch/score.ts";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { calculateDurationLearning } from "../apps/api/src/modules/repair-planning/duration-learning.ts";

export async function fixtureStudents(prisma, db) {
  assert(/^dormfix_check_[a-f0-9]{16}$/.test(db));
  assert.equal((await prisma.$queryRawUnsafe("SELECT current_database() AS name"))[0].name, db);
  const base = await prisma.user.findUniqueOrThrow({
    where: { email: "student1@dormfix.local" },
    include: { occupancies: { where: { active: true } } },
  });
  const students = Array.from({ length: 100 }, (_, i) => "poc.student" + (i + 1));
  // Test-only identities share an authorized building. No writes to the source database.
  await prisma.$transaction(
    students.map((name, i) =>
      prisma.user.create({
        data: {
          email: name + "@dormfix.local",
          passwordHash: base.passwordHash,
          role: "STUDENT",
          displayName: "实验学生" + (i + 1),
          studentNumber: "POC" + i,
          occupancies: {
            create: {
              roomId: base.occupancies[0].roomId,
              startDate: new Date("2026-09-01T00:00:00Z"),
              active: true,
            },
          },
        },
      }),
    ),
  );
  return students;
}

export async function racePlan({ prisma, order, partId, round, assign, change }) {
  const updateFirst = round % 2 !== 0;
  const serial = round >= 6;
  const first = updateFirst ? change : () => assign(order);
  const last = updateFirst ? () => assign(order) : change;
  const both = serial ? [await first(), await last()] : await Promise.all([first(), last()]);
  const [assigned, updated] = updateFirst ? both.reverse() : both;
  if (serial) {
    assert(assigned.ok);
    assert.equal(updated.ok, updateFirst);
  }
  assert(
    both.some((x) => x.ok) && both.every((x) => x.ok || x.status === 409),
    JSON.stringify(both.map((x) => [x.status, x.data.error])),
  );
  if (!assigned.ok) assert((await assign(order)).ok);
  const where = { workOrderId: order };
  const plan = await prisma.workOrderPartRequirement.findMany({ where });
  const reserved = await prisma.partReservation.findMany({
    where: { ...where, status: "RESERVED" },
    include: { stock: true },
  });
  assert.equal(plan.length, 1);
  assert.equal(plan[0].partId, partId);
  assert.equal(plan[0].quantityRequired, updated.ok ? 3 : 1);
  const byId = new Map();
  for (const row of reserved)
    byId.set(row.stock.partId, (byId.get(row.stock.partId) ?? 0) + row.quantity);
  assert.deepEqual(byId, new Map([[partId, plan[0].quantityRequired]]));
  assert.equal(await prisma.workAssignment.count({ where: { ...where, status: "ACTIVE" } }), 1);
  return {
    round,
    updateFirst,
    serial,
    assign: assigned.status,
    change: updated.status,
    retry: !assigned.ok,
    qty: plan[0].quantityRequired,
    reserved: byId.get(partId),
  };
}

export async function faultRecovery(prisma, require) {
  const {
    MockHousingAdapter,
  } = require("../apps/api/src/integrations/housing/mock-housing.adapter.ts");
  const {
    runIntegrationSync,
  } = require("../apps/api/src/modules/integration/integration.service.ts");
  const actor = await prisma.user.findFirstOrThrow({ where: { role: "SYSTEM_ADMIN" } });
  const sync = () => runIntegrationSync(actor, "HOUSING", "FULL");
  const counts = async () => [
    await prisma.dormitory.count(),
    await prisma.room.count(),
    await prisma.occupancy.count({ where: { active: true } }),
    await prisma.externalEntityMapping.count(),
  ];
  const before = await counts(),
    original = MockHousingAdapter.prototype.fetchSnapshot;
  let partial, failed;
  try {
    MockHousingAdapter.prototype.fetchSnapshot = async () => {
      throw new Error("PoC simulated housing timeout");
    };
    await assert.rejects(sync, /PoC simulated housing timeout/);
    failed = await prisma.syncJob.findFirstOrThrow({
      where: { externalSystem: "HOUSING" },
      orderBy: { startedAt: "desc" },
    });
    assert.equal(failed.status, "FAILED");
    assert.deepEqual(await counts(), before);
    MockHousingAdapter.prototype.fetchSnapshot = async function () {
      const data = await original.call(this);
      data.occupancies[0].roomNumber = "MISSING-ROOM";
      return data;
    };
    partial = await sync();
    assert.equal(partial.status, "PARTIALLY_SUCCEEDED");
    assert.equal(partial.failureCount, 1);
  } finally {
    MockHousingAdapter.prototype.fetchSnapshot = original;
  }
  const recovered = await sync(),
    again = await sync();
  assert.equal(recovered.status, "SUCCEEDED");
  assert.equal(again.status, "SUCCEEDED");
  const after = await counts();
  assert.deepEqual(after, before);
  return {
    before,
    after,
    status: [failed, partial, recovered, again].map((x) => x.status),
    failures: partial.failureCount,
  };
}

const round = (x) => Math.round(x * 100) / 100;
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
export async function runLoad({
  prisma,
  students,
  login,
  call,
  publicAreaId,
  categoryId,
  repairTypeId,
}) {
  const tokens = [];
  for (const name of students) tokens.push(await login(name));
  const samples = [],
    summary = [];
  async function burst(n, pass) {
    const start = performance.now();
    const rows = await Promise.all(
      tokens.slice(0, n).map(async (token, i) => {
        const t = performance.now();
        const res = await call("requests", token, {
          publicAreaId,
          categoryId,
          repairTypeId,
          title: "走廊照明故障 " + n + "-" + pass + "-" + i,
          description: "走廊灯具闪烁，无法正常照明。",
          reportedUrgency: "MEDIUM",
        });
        return { ms: round(performance.now() - t), status: res.status, id: res.data.request?.id };
      }),
    );
    const elapsed = performance.now() - start;
    const ids = rows.filter((r) => r.status >= 200 && r.status < 300).map((r) => r.id);
    assert(ids.every(Boolean));
    assert.equal(await prisma.maintenanceRequest.count({ where: { id: { in: ids } } }), ids.length);
    return { n, pass, elapsed, rows: rows.map(({ ms, status }) => ({ ms, status })) };
  }
  const warm = await burst(10, 0);
  assert(warm.rows.every((r) => r.status < 300));
  for (const [i, order] of [
    [10, 50, 100],
    [50, 100, 10],
    [100, 10, 50],
  ].entries())
    for (const n of order) samples.push(await burst(n, i + 1));
  for (const n of [10, 50, 100]) {
    const runs = samples.filter((x) => x.n === n);
    const rows = runs.flatMap((x) => x.rows),
      ms = rows.map((x) => x.ms).sort((a, b) => a - b);
    const quantile = (q) => ms[Math.ceil(ms.length * q) - 1];
    const ok = rows.filter((x) => x.status >= 200 && x.status < 300).length;
    summary.push({
      n,
      total: ms.length,
      ok,
      errors: ms.length - ok,
      avg: round(mean(ms)),
      p50: quantile(0.5),
      p95: quantile(0.95),
      p99: quantile(0.99),
      rps: round((ok * 1000) / runs.reduce((s, r) => s + r.elapsed, 0)),
    });
  }
  return { summary, samples };
}

// Paired scenarios: use the same input for each policy, then advance the estimator.
export function compareAlgorithms() {
  let seed = 20261227;
  const rand = (n) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  };
  const noise = Array.from({ length: 100 }, () => rand(11) - 5);
  const duration = [];
  for (const name of ["stable", "rise", "spikes"]) {
    let estimate = 30;
    const accepted = [],
      seen = [],
      rows = [];
    for (let i = 0; i < noise.length; i++) {
      const actual =
        30 +
        noise[i] +
        (name === "rise" ? Math.floor(i / 4) : name === "spikes" && (i + 1) % 10 === 0 ? 90 : 0);
      const average = seen.length ? Math.round(mean(seen)) : 30;
      const update = calculateDurationLearning({
        currentEstimateMinutes: estimate,
        sampleCount: accepted.length,
        configuredAlpha: 0.2,
        actualDurationMinutes: actual,
        historicalAcceptedDurations: accepted,
      });
      rows.push({ actual, fixed: 30, average, adaptive: estimate, accepted: update.accepted });
      seen.push(actual);
      if (update.accepted) accepted.push(actual);
      estimate = update.newEstimateMinutes;
    }
    const mae = (key) => round(mean(rows.map((r) => Math.abs(r.actual - r[key]))));
    duration.push({
      name,
      fixed: mae("fixed"),
      average: mae("average"),
      adaptive: mae("adaptive"),
      excluded: 100 - accepted.length,
      rows,
    });
  }
  // Candidate-level sensitivity only. Every candidate passed skills, availability and stock checks.
  const pools = Array.from({ length: 500 }, () =>
    Array.from({ length: 3 }, (_, id) => ({
      id,
      skill: 80 + 10 * rand(3),
      availability: 100,
      workload: 100 - 12.5 * rand(8),
      location: rand(2) ? 100 : 25,
      partsReadiness: 100,
    })),
  );
  let baseline;
  const ranking = [];
  for (const [name, weights] of [
    [
      "current",
      [
        SCORE_WEIGHTS.skill,
        SCORE_WEIGHTS.availability,
        SCORE_WEIGHTS.workload,
        SCORE_WEIGHTS.location,
        SCORE_WEIGHTS.partsReadiness,
      ].map((w) => w * 100),
    ],
    ["skills", [55, 25, 5, 10, 5]],
    ["balance", [20, 25, 40, 10, 5]],
    ["local", [20, 25, 20, 30, 5]],
  ]) {
    const [skill, availability, workload, location, partsReadiness] = weights.map((w) => w / 100);
    const score = (w) =>
      scoreDispatch(w, { skill, availability, workload, location, partsReadiness });
    const top = pools.map(
      (pool) => [...pool].sort((a, b) => score(b) - score(a) || a.id - b.id)[0],
    );
    baseline ??= top;
    ranking.push({
      name,
      weights,
      changes: top.filter((w, i) => w.id !== baseline[i].id).length,
      skill: round(mean(top.map((w) => w.skill))),
      utilization: round(mean(top.map((w) => 100 - w.workload))),
      local: round(100 * mean(top.map((w) => Number(w.location === 100)))),
    });
  }
  return { seed: 20261227, duration, ranking };
}
