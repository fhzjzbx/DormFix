import { Buffer } from "node:buffer";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { randomBytes } from "node:crypto";
import { promisify } from "node:util";
import { execFile, spawn } from "node:child_process";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import "dotenv/config";
import pg from "pg";
import express from "express";
import {
  fixtureStudents,
  runLoad,
  faultRecovery,
  racePlan,
  compareAlgorithms,
} from "./poc-experiments.mjs";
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
  const web = express();
  web.use((req, res, next) => (req.path.startsWith("/api/") ? api(req, res, next) : next()));
  web.use(express.static("apps/web/dist", { index: false }));
  web.use((req, res) =>
    res.send(
      fs
        .readFileSync("apps/web/dist/index.html", "utf8")
        .replace(
          "<head>",
          "<head><script>const originalFetch=window.fetch.bind(window);window.fetch=(u,...args)=>{const url=new URL(u,location.origin);return originalFetch(url.pathname+url.search,...args)}</script>",
        ),
    ),
  );
  await new Promise((done) => {
    server = web.listen(0, "127.0.0.1", done);
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  const env = {
    ...process.env,
    DORMFIX_SECOND_STUDENT: students[0] + "@dormfix.local",
    DORMFIX_TEST_API: origin + "/api",
    DORMFIX_TEST_WEB: origin,
  };
  const result = await promisify(execFile)(
    "pwsh.exe",
    ["-NoProfile", "-File", "scripts/test-final-e2e.ps1"],
    { env, windowsHide: true },
  );
  console.log(result.stdout.slice(-850));
  assert.match(result.stdout, /Two students: shared progress/);
  const summary = result.stdout.split("Final acceptance summary").at(-1).trim();
  const results = { summary, algorithms: compareAlgorithms(), races: [], parts: {} };
  await promisify(execFile)(
    process.execPath,
    [
      "--import",
      "tsx",
      "--test",
      "apps/api/tests/integration/active-assignment.integration.test.ts",
    ],
    { env, windowsHide: true },
  );
  console.log("Integration passed");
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
  const admin = await login("admin1"),
    student = await login("student1");
  for (const view of ["stock", "requests", "ledger", "stats"]) {
    const r = await ok("inventory?view=" + view, admin);
    assert(r.stocks.length > 0);
    if (view === "ledger" || view === "stats") assert(r.events.length > 0);
  }
  console.log("Stock, requests, ledger and stats passed");
  const { publicAreaId, categoryId, repairTypeId } =
    await prisma.maintenanceRequest.findFirstOrThrow({
      where: { title: { startsWith: "FINAL E2E shared light" } },
    });
  async function newRequest() {
    const { request } = await ok("requests", student, {
      publicAreaId,
      categoryId,
      repairTypeId,
      title: "走廊灯具故障",
      description: "走廊灯具闪烁，无法正常照明。",
      reportedUrgency: "MEDIUM",
    });
    await ok(
      "admin/requests/" + request.id + "/review",
      admin,
      { decision: "ACCEPT", repairTypeId, reason: "现场核实" },
      "PATCH",
    );
    return request.id;
  }
  const base = "admin/work-orders";
  const partId = (await prisma.part.findFirstOrThrow({ where: { code: "PART-LED-9W" } })).id;
  const create = (id) =>
    call(base, admin, {
      requestIds: [id],
      priority: "MEDIUM",
      parts: [{ partId, quantityRequired: 1, required: true }],
    });
  function winner(pair) {
    assert.equal(
      pair.filter((x) => x.ok).length,
      1,
      JSON.stringify(pair.map((r) => [r.status, r.data.error])),
    );
    assert(
      pair.every((x) => x.ok || x.status === 409),
      JSON.stringify(pair.map((x) => [x.status, x.data.error])),
    );
    return pair.find((x) => x.ok).data;
  }
  const id = await newRequest();
  const creations = await Promise.all([create(id), create(id)]);
  const a = winner(creations).workOrder.id;
  const b = (await create(await newRequest())).data.workOrder.id;
  const slot = new Date();
  slot.setUTCDate(slot.getUTCDate() + 5);
  slot.setUTCHours(1, 0, 0, 0);
  const candidates = (
    await ok(base + "/" + a + "/dispatch/recommendations", admin, { desiredStartAt: slot })
  ).candidates.filter((x) => x.eligible);
  const wang = candidates.find((x) => x.worker.email.startsWith("worker.wang"));
  assert(wang);
  const assign = (order, w = wang) =>
    call(base + "/" + order + "/dispatch/assignments", admin, {
      workerProfileId: w.workerProfileId,
      scheduledStartAt: slot,
    });
  const roster = await ok(base + "/" + b + "/dispatch/roster", admin, { desiredStartAt: slot });
  assert(
    roster.workers.some(
      (person) => person.workerProfileId === wang.workerProfileId && !person.reason,
    ),
  );
  assert.equal(await prisma.workAssignment.count({ where: { workOrderId: b } }), 0);
  const assigned = await Promise.all([assign(a), assign(b)]);
  winner(assigned);
  const task = assigned[0].ok ? a : b;
  console.log("Concurrent creation and overlapping dispatch passed");
  assert.equal(await prisma.requestWorkOrder.count({ where: { requestId: id, active: true } }), 1);
  assert.equal(
    await prisma.workAssignment.count({
      where: { workerProfileId: wang.workerProfileId, scheduledStartAt: slot, status: "ACTIVE" },
    }),
    1,
  );
  const late = await newRequest();
  await ok(base + "/" + task + "/requests/" + late, admin, {});
  assert.equal((await call(base + "/" + task + "/requests/" + late, admin, {})).status, 409);
  assert.equal(
    await prisma.requestWorkOrder.count({ where: { workOrderId: task, active: true } }),
    2,
  );
  assert.equal(
    await prisma.workAssignment.count({ where: { workOrderId: task, status: "ACTIVE" } }),
    1,
  );
  console.log("Additional report linked without redispatch");
  const other = task === a ? b : a;
  slot.setUTCHours(3);

  const checkPlan = (order, round) =>
    racePlan({
      prisma,
      order,
      partId,
      round,
      assign,
      change: () =>
        call(
          base + "/" + order + "/plan/parts",
          admin,
          { parts: [{ partId, quantityRequired: 3, required: true }] },
          "PUT",
        ),
    });
  results.races.push(await checkPlan(other, 0));
  const where = { workOrderId: other };
  const assignment = await prisma.workAssignment.findFirstOrThrow({ where });
  const alternate = candidates.find((x) => x.workerProfileId !== wang.workerProfileId);
  assert(alternate, "No alternate");
  const worker = await login("worker.wang");
  const changed = await Promise.all([
    call(base + "/" + other + "/dispatch/assignments", admin, {
      workerProfileId: alternate.workerProfileId,
      scheduledStartAt: slot,
      replaceAssignmentId: assignment.id,
    }),
    call("worker/tasks/" + other + "/execution/start", worker, {
      workDescription: "检查照明线路",
    }),
  ]);
  winner(changed);
  const active = await prisma.workAssignment.findMany({
    where: { workOrderId: other, status: "ACTIVE" },
  });
  assert.equal(active.length, 1);
  assert.equal(
    active[0].workerProfileId,
    changed[0].ok ? alternate.workerProfileId : wang.workerProfileId,
  );
  console.log("Plan and reservation consistency, reassignment and start passed");
  const chrome = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
  assert(fs.existsSync(chrome), "Set CHROME_PATH to the local Chrome executable");
  const profile = path.join(tmp, "browser");
  const proc = spawn(
    chrome,
    [
      "--headless",
      "--disable-gpu",
      "--no-first-run",
      "--disable-background-networking",
      "--user-data-dir=" + profile,
      "--window-size=1440,1200",
      "--remote-debugging-port=0",
      "about:blank",
    ],
    { windowsHide: true, stdio: "ignore" },
  );
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  let socket;
  try {
    const portFile = path.join(profile, "DevToolsActivePort");
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
    const port = Number(fs.readFileSync(portFile, "utf8").split("\n")[0]);
    const pages = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
    socket = new globalThis.WebSocket(pages.find((p) => p.type === "page").webSocketDebuggerUrl);
    await new Promise((done) => (socket.onopen = done));
    let sequence = 0;
    const pending = new Map();
    socket.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      pending.get(m.id)?.(m.result);
      pending.delete(m.id);
    };
    function send(method, params = {}) {
      return new Promise((done) => {
        const id = ++sequence;
        pending.set(id, done);
        socket.send(JSON.stringify({ method, id, params }));
      });
    }
    async function js(expression) {
      return (await send("Runtime.evaluate", { expression, returnByValue: true }))?.result?.value;
    }
    async function until(expression) {
      for (let i = 0; i < 80; i++) {
        if (await js("Boolean(" + expression + ")")) return;
        await sleep(100);
      }
      throw Error(
        "Browser timeout " + expression + " " + (await js("document.body.innerText.slice(-220)")),
      );
    }
    const evidence = async (name) => {
      if (process.env.DORMFIX_EVIDENCE !== "1") return;
      const folder = process.env.DORMFIX_EVIDENCE_DIR || "docs/testing/evidence";
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(
        folder + "/" + name + ".png",
        Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"),
      );
    };
    const click = (text) =>
      '[...document.querySelectorAll("button")].find(b=>b.innerText.trim()===' +
      JSON.stringify(text) +
      ")";
    for (const name of ["li", "zhou", "chen", "sun", "zhao", "wang"]) {
      await send("Page.navigate", { url: origin + "/login" });
      await until('document.querySelectorAll(".demo-box button").length===9');
      if (name === "li") await evidence("demo-accounts");
      await js(
        '[...document.querySelectorAll(".demo-box button")].find(b=>b.innerText.includes("worker.' +
          name +
          '@")).click()',
      );
      await until(
        'document.querySelector("input[type=email]").value.startsWith("worker.' + name + '@")',
      );
      await js(
        'const p=document.querySelector("input[type=password]");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(p,"DormFix123!");p.dispatchEvent(new Event("input",{bubbles:true}));p.form.requestSubmit()',
      );
      await until('location.pathname==="/worker/dashboard"');
      if (name !== "wang") await js("localStorage.clear()");
    }
    console.log("All six Chrome login buttons passed");
    await send("Page.navigate", { url: origin + "/worker/tasks/" + task });
    await until(click("45 分"));
    await until(click("开始维修"));
    assert(await js('document.body.innerText.includes("走廊灯具闪烁")'));
    await until(
      'document.querySelector(".stock-extra button:not(:disabled)") && document.querySelector(".consumption-box input")?.max==="1"',
    );
    await until('document.querySelector(".stock-extra > button:not(:disabled)")');
    await js('document.querySelector(".stock-extra > button").click()');
    await until('document.querySelector(".stock-extra select").value===' + JSON.stringify(partId));
    await js(
      'document.querySelector(".stock-extra input[name=quantity]").value="2";document.querySelector(".stock-extra input[name=reason]").value="现场需更换三盏灯";document.querySelector(".stock-extra form").requestSubmit()',
    );
    await until(click("撤回申请"));
    const pendingPart = await prisma.partRequest.findFirstOrThrow({
      where: { workOrderId: task, status: "PENDING", partId },
    });
    assert.equal(pendingPart.quantity, 2);
    await ok("inventory/review", admin, { id: pendingPart.id, approve: true });
    await js(click("刷新审批与预留") + ".click()");
    await until('document.querySelector(".consumption-box input")?.max==="3"');
    console.log("Scheduled task: 1 planned + 2 approved = 3 available");
    await js(click("45 分") + ".click()");
    await until('document.querySelector(".field-minutes input").value==="45"');
    await js(click("开始维修") + ".click()");
    await until(click("暂停"));
    await js(
      'window.prompt=()=>null;window.pauses=0;const prev=window.fetch;window.fetch=(u,...args)=>{if(String(u).includes("/pause"))window.pauses++;return prev(u,...args)};' +
        click("暂停") +
        ".click()",
    );
    await sleep(300);
    assert.equal(await js("window.pauses"), 0);
    await js('window.prompt=()=>"等待现场确认";' + click("暂停") + ".click()");
    await until(click("恢复维修"));
    await evidence("worker-paused");
    await js(click("恢复维修") + ".click()");
    await until(click("暂停"));
    console.log("Worker description, cancellation, pause and resume passed");
    const refresh = async (count) => {
      await js(click("刷新审批与预留") + ".click()");
      await until('document.querySelectorAll(".consumption-box input").length===' + count);
    };
    async function requestPart(partId, quantity, withdraw = false) {
      await ok("inventory/request", worker, {
        workOrderId: task,
        partId,
        quantity,
        reason: "测试现场追加",
      });
      const { id } = await prisma.partRequest.findFirstOrThrow({
        where: { workOrderId: task, status: "PENDING" },
      });
      if (withdraw) await ok("inventory/withdraw", worker, { id });
      else await ok("inventory/review", admin, { id, approve: true });
    }
    await requestPart(partId, 3, true);

    await refresh(1);
    await js(
      'const usage=document.querySelector(".consumption-box input");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(usage,"2");usage.dispatchEvent(new Event("input",{bubbles:true}))',
    );
    const second = (
      await prisma.inventoryStock.findFirstOrThrow({
        where: { partId: { not: partId }, quantityOnHand: { gte: 2 } },
      })
    ).partId;
    await requestPart(second, 1);
    await refresh(2);
    const values = await js(
      'Object.fromEntries([...document.querySelectorAll(".consumption-box [data-part-id]")].map(el=>[el.dataset.partId,Number(el.querySelector("input").value)]))',
    );
    assert.deepEqual(values, { [partId]: 2, [second]: 0 });
    const balance = async () =>
      (await prisma.inventoryStock.aggregate({ where: { partId }, _sum: { quantityOnHand: true } }))
        ._sum.quantityOnHand;
    const before = await balance();
    const extraBalance = async () =>
      (
        await prisma.inventoryStock.aggregate({
          where: { partId: second },
          _sum: { quantityOnHand: true },
        })
      )._sum.quantityOnHand;
    const beforeExtra = await extraBalance();
    await evidence("worker-parts");
    await ok("worker/tasks/" + task + "/execution/complete", worker, {
      workerReportedMinutes: 20,
      endedAt: new Date(Date.now() + 600000),
      workDescription: "已修复并测试",
      consumptions: [{ partId, quantity: 2 }],
    });
    assert.equal(
      await prisma.partReservation.count({ where: { workOrderId: task, status: "RESERVED" } }),
      0,
    );
    assert.equal(await balance(), before - 2);
    assert.equal(
      (
        await prisma.partConsumption.aggregate({
          where: { partId, repairRecord: { workOrderId: task } },
          _sum: { quantity: true },
        })
      )._sum.quantity,
      2,
    );
    assert.equal(await extraBalance(), beforeExtra);
    assert.equal(
      await prisma.partConsumption.count({
        where: { partId: second, repairRecord: { workOrderId: task } },
      }),
      0,
    );
    results.parts = {
      before,
      after: await balance(),
      used: 2,
      extraUsed: 0,
      beforeExtra,
      afterExtra: await extraBalance(),
      reservedAfter: 0,
    };
    console.log("Automatic stock decrement and ledger match 2 units");
    console.log("Parts withdrawal, approval, refresh, consumption and release passed");
    await ok("requests", student, {
      publicAreaId,
      categoryId,
      repairTypeId,
      title: "待审核照明故障",
      description: "公共区域灯具异常闪烁。",
      reportedUrgency: "MEDIUM",
    });
    await js("localStorage.clear()");
    await send("Page.navigate", { url: origin + "/login" });
    await until('document.querySelectorAll(".demo-box button").length===9');
    await js('document.querySelectorAll(".demo-box button")[1].click()');
    await sleep(100);
    await js(
      'const p=document.querySelector("input[type=password]");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(p,"DormFix123!");p.dispatchEvent(new Event("input",{bubbles:true}));p.form.requestSubmit()',
    );
    await until('location.pathname==="/admin/dashboard"');
    await until('document.querySelector(".approval-link")?.innerText.includes("0 份")');
    await js('document.querySelector(".approval-link").click()');
    await until(
      'document.querySelector(".stock-page .execution-actions .primary-button")?.innerText.includes("审批")',
    );
    console.log("Dashboard approval shortcut passed");
    for (const [route, label] of [
      ["/admin/requests", "驳回"],
      ["/admin/work-orders/" + task, "验收未通过"],
    ]) {
      await send("Page.navigate", { url: origin + route });
      await until(click(label));
      assert(!(await js('document.querySelector("a[href=\\"/admin/audit\\"]")?.innerText')));
      await js(
        'window.prompt=()=>null;window.writes=0;const prev=window.fetch;window.fetch=(u,o)=>{if(o?.method&&o.method!=="GET")window.writes++;return prev(u,o)};' +
          click(label) +
          ".click()",
      );
      await sleep(250);
      assert.equal(await js("window.writes"), 0);
    }
    console.log("Admin cancellation of rejection and failed verification passed");
    await ok(base + "/" + task + "/verification", admin, { result: "PASSED", notes: "验收通过" });
    const observed = await prisma.workOrder.findUniqueOrThrow({ where: { id: task } });
    assert.equal(observed.workerEstimateMinutes, 45);
    assert.equal(observed.workerReportedMinutes, 20);
    const sample = await prisma.repairTimeProfileUpdate.findUniqueOrThrow({
      where: { sourceWorkOrderId: task },
    });
    assert.equal(sample.actualDurationMinutes, observed.actualRepairDurationMinutes);
    assert.equal(sample.learningMinutes, Math.round((140 + 3 * sample.actualDurationMinutes) / 10));
    console.log("Direct roster and field duration feedback passed");
    await send("Page.reload", {});
    await until(
      'document.body.innerText.includes("已关闭") && document.body.innerText.includes("王师傅")',
    );
    assert.equal(await js('document.body.innerText.includes("尚未派工")'), false);
    await evidence("admin-closed");
    for (const [name, route, dest] of [
      ["worker.wang", "/worker/notifications", "/worker/tasks/" + task],
      ["system.admin", "/system/notifications", "/system/operations"],
    ]) {
      const auth = await ok("auth/login", "", {
        email: name + "@dormfix.local",
        password: "DormFix123!",
      });
      await prisma.notification.create({
        data: {
          recipientId: auth.user.id,
          type: "SYSTEM",
          title: "历史异常通知测试",
          body: "检查跳转",
          route: "/admin/work-orders/" + task,
        },
      });
      await js(
        'localStorage.setItem("dormfix.session.v1",' + JSON.stringify(JSON.stringify(auth)) + ")",
      );
      await send("Page.navigate", { url: origin + route });
      await until(
        '[...document.querySelectorAll(".notification-item")].some(a=>a.innerText.includes("历史异常通知测试")&&a.pathname===' +
          JSON.stringify(dest) +
          ")",
      );
    }
    console.log("Closed order and historical notification routing passed");
    const studentAuth = await ok("auth/login", "", {
      email: "student1@dormfix.local",
      password: "DormFix123!",
    });
    await js(
      'localStorage.setItem("dormfix.session.v1",' +
        JSON.stringify(JSON.stringify(studentAuth)) +
        ")",
    );
    await send("Page.navigate", { url: origin + "/student/requests/new" });
    await until('document.querySelector(".location-shortcuts button")');
    await js(
      '(()=>{const input=document.querySelector("form textarea");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(input,"测试草稿内容");input.dispatchEvent(new Event("input",{bubbles:true}))})()',
    );
    await js(
      '(()=>{const x=document.querySelector("form input[type=file]");const dt=new DataTransfer();dt.items.add(new File(["img"],"draft-photo.png",{type:"image/png"}));x.files=dt.files;x.dispatchEvent(new Event("change",{bubbles:true}))})()',
    );
    await until('document.body.innerText.includes("已选择 1 张")');
    await sleep(250);
    await until('document.querySelector(".draft-line").innerText.includes("已自动保存")');
    await send("Page.reload", {});
    await until('document.querySelector(".draft-line")?.innerText.includes("已恢复")');
    assert.equal(await js('document.querySelector("form textarea").value'), "测试草稿内容");
    await until('document.body.innerText.includes("已选择 1 张")');
    console.log("Draft photo restored");
    assert(await js('document.querySelector("input[type=date]").min'));
    await js(
      '(()=>{const input=document.querySelector("input[type=date]");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"2035-01-01");input.dispatchEvent(new Event("input",{bubbles:true}))})()',
    );
    await until('document.querySelectorAll(".time-slot button").length===287');
    assert(
      await js(
        '[...document.querySelectorAll(".time-slot button")].every(b=>Number(b.textContent.slice(-2))%5===0)',
      ),
    );
    console.log("Draft and five-minute slots passed");
    const quick = 'document.querySelector(".location-shortcuts")?.innerText';
    assert.match(await js(quick), /床架/);
    await js('document.querySelectorAll(".choice-card")[1].click()');
    await until('document.querySelector(".choice-row + select")');
    assert.equal(await js('document.querySelectorAll(".time-slot").length'), 0);
    for (const [name, feature] of [
      ["电梯间", "电梯停运"],
      ["走廊", "感应灯"],
      ["公共卫生间", "小便池"],
      ["茶水间", "微波炉"],
    ]) {
      await js(
        '(()=>{const s=document.querySelector(".choice-row + select");s.value=[...s.options].find(o=>o.text.includes(' +
          JSON.stringify(name) +
          ')).value;s.dispatchEvent(new Event("change",{bubbles:true}))})()',
      );
      await until(quick + ".includes(" + JSON.stringify(feature) + ")");
      assert.equal(
        await js('document.querySelector(".location-shortcuts + .field-grid select").value'),
        "",
      );
      assert.doesNotMatch(await js(quick), /床架/);
      await js('document.querySelector(".location-shortcuts button").click()');
      await until('document.querySelector(".location-shortcuts + .field-grid select").value');
    }
    assert.match(await js(quick), /饮水机/);
    assert.match(await js(quick), /椅子塌陷/);
    const microwave = await prisma.repairType.findUniqueOrThrow({
      where: { code: "ELECTRICAL_MICROWAVE" },
    });
    for (const [area, expected] of [
      ["BATHROOM", false],
      ["PANTRY", true],
    ]) {
      const location = await prisma.publicArea.findUniqueOrThrow({
        where: { code: "DORM-A-F3-" + area },
      });
      const result = await call("requests", studentAuth.accessToken, {
        publicAreaId: location.id,
        categoryId: microwave.categoryId,
        repairTypeId: microwave.id,
        title: "微波炉不加热",
        description: "微波炉可以启动但无法加热食物。",
        reportedUrgency: "MEDIUM",
      });
      assert.equal(result.ok, expected);
      if (!expected) assert.equal(result.status, 400);
    }
    console.log("Location filtering and submission checks passed");
  } finally {
    socket?.send(JSON.stringify({ method: "Browser.close", id: 99999 }));
    await sleep(800);
    if (proc.exitCode === null) proc.kill();
  }
  for (let round = 1; round < 8; round++) {
    slot.setUTCDate(slot.getUTCDate() + 1);
    const fresh = await create(await newRequest());
    assert(fresh.ok);
    results.races.push(await checkPlan(fresh.data.workOrder.id, round));
  }
  results.housing = await faultRecovery(prisma, require);
  results.load = await runLoad({
    prisma,
    students,
    login,
    call,
    publicAreaId,
    categoryId,
    repairTypeId,
  });
  results.pairs = [creations, assigned, changed].map((pair) => pair.map((x) => x.status));
  results.finishedAt = new Date().toISOString();
  console.log(JSON.stringify(results.races), results.housing, results.load.summary);
  if (process.env.DORMFIX_POC_OUTPUT)
    fs.writeFileSync(process.env.DORMFIX_POC_OUTPUT, JSON.stringify(results, null, 2));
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
