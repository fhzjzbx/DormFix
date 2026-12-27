import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { randomBytes, createHash } from "node:crypto";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import "dotenv/config";
import pg from "pg";

import { fixtureStudents, runLoad } from "./poc-experiments.mjs";
const require = createRequire(import.meta.url);
const url = new URL(process.env.DATABASE_URL);
assert(["localhost", "127.0.0.1"].includes(url.hostname));
const db = "dormfix_check_" + randomBytes(8).toString("hex");
const control = new pg.Client({ connectionString: url.href });
await control.connect();
let server,
  prisma,
  created = false;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dormfix-check-"));
try {
  await control.query("CREATE DATABASE " + db);
  created = true;
  url.pathname = "/" + db;
  process.env.DATABASE_URL = url.href;
  process.env.ATTACHMENT_STORAGE_DIR = tmp;
  const client = new pg.Client({ connectionString: url.href });
  await client.connect();
  try {
    assert.equal((await client.query("select current_database() as db")).rows[0].db, db);
    for (const dir of fs
      .readdirSync("prisma/migrations")
      .filter((x) => /^\d/.test(x))
      .sort())
      await client.query(fs.readFileSync("prisma/migrations/" + dir + "/migration.sql", "utf8"));
  } finally {
    await client.end();
  }
  await promisify(execFile)(process.execPath, ["--import", "tsx", "prisma/seed/index.ts"], {
    windowsHide: true,
  });
  prisma = require("../apps/api/src/config/database.ts").prisma;
  const students = await fixtureStudents(prisma, db);
  const api = require("../apps/api/src/app.ts").app;
  await new Promise((done) => {
    server = api.listen(0, "127.0.0.1", done);
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  async function call(route, token, body, method = body ? "POST" : "GET") {
    const response = await fetch(origin + "/api/" + route, {
      method,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify(body),
    });
    const data = response.status === 204 ? {} : await response.json();
    return { ok: response.ok, status: response.status, data };
  }
  async function ok(...args) {
    const r = await call(...args);
    assert(r.ok, args[0] + " " + r.status + " " + JSON.stringify(r.data.error));
    return r.data;
  }
  const login = async (name) =>
    (await ok("auth/login", "", { email: name + "@dormfix.local", password: "DormFix123!" }))
      .accessToken;

  const token = await login("student1");
  const form = await ok("reference/student-form", token);
  const area = form.publicAreas[0];
  const category = form.categories.find((c) => c.code === "ELECTRICAL");
  const type = category.repairTypes.find((t) => t.code === "ELECTRICAL_LIGHT_FAILURE");
  const location = { publicAreaId: area.id, categoryId: category.id, repairTypeId: type.id };
  const body = {
    ...location,
    title: "照明故障回执检查",
    description: "灯具闪烁，无法正常照明。",
    reportedUrgency: "MEDIUM",
  };
  const trace = [];
  const original = pg.Client.prototype.query;
  let receipt;
  try {
    pg.Client.prototype.query = function (statement, ...rest) {
      const text = typeof statement === "string" ? statement : statement.text;
      trace.push(
        [text.trim().split(/\s/)[0], text.match(/(?:FROM|INTO)\s+(?:"public"\.)?"(\w+)"/i)?.[1]]
          .filter(Boolean)
          .join(" "),
      );
      return original.call(this, statement, ...rest);
    };
    receipt = (await ok("requests", token, body)).request;
  } finally {
    pg.Client.prototype.query = original;
  }
  assert(trace.length > 0);
  async function checkReceipt(request) {
    const detail = await ok("requests/" + request.id, token);
    assert.deepEqual(request, detail.request);
  }
  await checkReceipt(receipt);
  const roomId = (
    await prisma.occupancy.findFirstOrThrow({
      where: { studentId: receipt.requesterId, active: true },
    })
  ).roomId;
  await checkReceipt(
    (await ok("requests", token, { ...body, publicAreaId: undefined, roomId })).request,
  );
  for (const [override, status] of [
    [{ publicAreaId: undefined, roomId: "wrong" }, 403],
    [{ publicAreaId: "wrong" }, 404],
    [{ categoryId: "wrong" }, 404],
    [{ repairTypeId: "wrong" }, 400],
  ]) {
    assert.equal((await call("requests", token, { ...body, ...override })).status, status);
  }
  const load = await runLoad({ prisma, students, login, call, ...location });
  const ids = (
    await prisma.maintenanceRequest.findMany({
      where: {
        title: { startsWith: "走廊照明故障 " },
        requester: { email: { startsWith: "poc.student" } },
      },
      select: { id: true },
    })
  ).map((r) => r.id);
  assert.equal(ids.length, 490);
  const history = await prisma.requestStatusHistory.findMany({
    where: { requestId: { in: ids }, toStatus: "SUBMITTED" },
    select: { requestId: true },
  });
  const audit = await prisma.auditEvent.findMany({
    where: { entityId: { in: ids }, action: "MAINTENANCE_REQUEST_CREATED" },
    select: { entityId: true },
  });
  for (const keys of [history.map((r) => r.requestId), audit.map((r) => r.entityId)]) {
    assert.equal(keys.length, ids.length);
    assert.deepEqual(new Set(keys), new Set(ids));
  }
  const files = ["maintenance-request.service.ts", "maintenance-request.repository.ts"];
  const hashes = Object.fromEntries(
    files.map((file) => [
      file,
      createHash("sha256")
        .update(fs.readFileSync("apps/api/src/modules/maintenance-request/" + file))
        .digest("hex"),
    ]),
  );
  const result = {
    finishedAt: new Date().toISOString(),
    node: process.version,
    system: os.release(),
    cpu: os.cpus()[0].model,
    ramGiB: Math.round(os.totalmem() / 2 ** 30),
    postgres: (await control.query("show server_version")).rows[0].server_version,
    area: area.code,
    hashes,
    trace,
    checks: {
      receipts: 2,
      invalidInputs: 4,
      withWarmup: ids.length,
      histories: history.length,
      audits: audit.length,
    },
    ...load,
  };
  console.log(trace, load.summary);
  if (process.env.DORMFIX_POC_OUTPUT)
    fs.writeFileSync(process.env.DORMFIX_POC_OUTPUT, JSON.stringify(result, null, 2));
} catch (e) {
  console.error(e.stack?.slice(0, 700), e.stdout?.slice(-300), e.stderr?.slice(-700) || e.message);
  process.exitCode = 1;
} finally {
  server?.close();
  await prisma?.$disconnect();
  if (created && /^dormfix_check_[a-f0-9]{16}$/.test(db))
    await control.query("DROP DATABASE " + db);
  await control.end();
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
}
