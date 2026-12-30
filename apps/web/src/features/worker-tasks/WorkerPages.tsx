import { ExtraParts } from "../Inventory";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiFetch, reportUiError } from "../../app/api";
import { useAuth } from "../../app/auth";
import type { WorkOrderSummary, WorkerTaskAssignment } from "../../app/types";
import {
  EmptyState,
  ErrorBox,
  Info,
  Metric,
  PageTitle,
  StatusBadge,
  displayChineseText,
  formatDate,
  statusLabel,
  locationText,
} from "../shared/page-ui";

export function WorkerDashboardPage() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<WorkerTaskAssignment[]>([]);
  useEffect(() => {
    apiFetch<{ tasks: WorkerTaskAssignment[] }>("/worker/tasks?includeCompleted=true")
      .then((r) => setTasks(r.tasks))
      .catch(reportUiError);
  }, []);
  const active = tasks.filter((t) =>
    ["ASSIGNED", "SCHEDULED", "IN_PROGRESS", "WAITING_FOR_PARTS"].includes(t.workOrder.status),
  );
  return (
    <>
      <div className="welcome-banner worker">
        <div>
          <span className="eyebrow">维修工作台</span>
          <h1>你好，{user?.displayName}！</h1>
          <p>查看已分配任务、维修排期与现场执行状态，准确记录有效维修时间和材料使用。</p>
        </div>
        <Link className="banner-cta" to="/worker/tasks">
          <span>⚙</span>
          <div>
            <strong>开始处理任务</strong>
            <small>当前 {active.length} 项进行中</small>
          </div>
          <b>›</b>
        </Link>
      </div>
      <div className="metric-grid">
        <Metric
          label="待开始"
          value={tasks.filter((t) => ["ASSIGNED", "SCHEDULED"].includes(t.workOrder.status)).length}
          note="已分配/已排期"
          tone="orange"
        />
        <Metric
          label="维修中"
          value={tasks.filter((t) => t.workOrder.status === "IN_PROGRESS").length}
          note="正在现场处理"
          tone="blue"
        />
        <Metric
          label="等待配件"
          value={tasks.filter((t) => t.workOrder.status === "WAITING_FOR_PARTS").length}
          note="暂停计时"
          tone="purple"
        />
        <Metric
          label="已完成"
          value={tasks.filter((t) => ["COMPLETED", "CLOSED"].includes(t.workOrder.status)).length}
          note="待验收或已关闭"
          tone="green"
        />
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>当前维修任务</h2>
            <p>按排期和状态进入具体执行页。</p>
          </div>
          <Link to="/worker/tasks">查看全部 ›</Link>
        </div>
        <div className="card-list">
          {active.slice(0, 5).map((t) => {
            const w = t.workOrder;
            return (
              <Link className="work-card" key={t.id} to={`/worker/tasks/${w.id}`}>
                <div>
                  <span className="wo-number">{w.workOrderNo}</span>
                  <h3>{displayChineseText(w.title)}</h3>
                  <p>{locationText(w)}</p>
                  <p>{displayChineseText(w.repairType?.name)}</p>
                </div>
                <div className="work-meta">
                  <span>
                    紧急程度 <StatusBadge status={w.priority} />
                  </span>{" "}
                  <StatusBadge status={w.status} />
                  <small>{formatDate(t.scheduledStartAt ?? w.repairPlan?.scheduledStartAt)}</small>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </>
  );
}

export function WorkerTasksPage({ mode = "all" }: { mode?: "all" | "schedule" | "history" }) {
  const [tasks, setTasks] = useState<WorkerTaskAssignment[]>([]);
  useEffect(() => {
    apiFetch<{ tasks: WorkerTaskAssignment[] }>(
      mode === "history" ? "/worker/tasks?includeCompleted=true" : "/worker/tasks",
    )
      .then((r) => setTasks(r.tasks))
      .catch(reportUiError);
  }, [mode]);
  const startOf = (t: WorkerTaskAssignment) =>
    t.scheduledStartAt ?? t.workOrder.repairPlan?.scheduledStartAt;
  const filtered = tasks.filter((t) =>
    mode === "history"
      ? ["COMPLETED", "CLOSED"].includes(t.workOrder.status)
      : mode === "schedule"
        ? ["ASSIGNED", "SCHEDULED", "IN_PROGRESS", "WAITING_FOR_PARTS"].includes(t.workOrder.status)
        : true,
  );
  const groups = new Map<string, WorkerTaskAssignment[]>();
  if (mode === "schedule")
    filtered.sort(
      (a, b) => Date.parse(startOf(a) ?? "9999-12-31") - Date.parse(startOf(b) ?? "9999-12-31"),
    );
  for (const t of filtered) {
    const start = startOf(t);
    const key =
      mode !== "schedule"
        ? ""
        : start
          ? new Date(start).toLocaleDateString("zh-CN", {
              year: "numeric",
              month: "long",
              day: "numeric",
              weekday: "long",
            })
          : "时间待定";
    const rows = groups.get(key) ?? [];
    rows.push(t);
    groups.set(key, rows);
  }
  return (
    <>
      <PageTitle
        eyebrow="维修任务"
        title={mode === "history" ? "维修记录" : mode === "schedule" ? "日程安排" : "我的工单"}
        description="仅显示当前账号获授权的维修任务。"
      />
      <section className="panel">
        {Array.from(groups, ([day, rows]) => (
          <section key={day}>
            {day && (
              <h2>
                {day} · {rows.length} 项
              </h2>
            )}
            <div className="card-list">
              {rows.map((t) => {
                const w = t.workOrder;
                return (
                  <Link className="work-card" key={t.id} to={`/worker/tasks/${w.id}`}>
                    <div>
                      <span className="wo-number">{w.workOrderNo}</span>
                      <h3>{displayChineseText(w.title)}</h3>
                      <p>{locationText(w)}</p>
                      <p>
                        {displayChineseText(w.repairType?.category?.name)} ·{" "}
                        {displayChineseText(w.repairType?.name)}
                      </p>
                    </div>
                    <div className="work-meta">
                      <span>
                        紧急程度 <StatusBadge status={w.priority} />
                      </span>{" "}
                      <StatusBadge status={w.status} />
                      <small>
                        {formatDate(startOf(t))}
                        {mode === "schedule" && t.scheduledEndAt
                          ? " 至 " + formatDate(t.scheduledEndAt)
                          : ""}
                      </small>
                      <small>预计 {w.estimatedDurationMinutes} 分钟</small>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
        {!filtered.length && (
          <EmptyState title="暂无任务" body="当前筛选条件下没有分配给你的维修任务。" />
        )}
      </section>
    </>
  );
}

function reservedParts(order: WorkOrderSummary) {
  const items = new Map<string, { id: string; name: string; unit: string; quantity: number }>();
  for (const row of order.partReservations ?? []) {
    if (row.status !== "RESERVED") continue;
    const { id, name, unit } = row.stock.part;
    items.set(id, {
      id,
      name,
      unit: !unit || unit === "piece" ? "件" : unit,
      quantity: (items.get(id)?.quantity ?? 0) + row.quantity,
    });
  }
  return Array.from(items.values());
}
export function WorkerTaskDetailPage() {
  const { id } = useParams();
  const [order, setOrder] = useState<WorkOrderSummary | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [estimate, setEstimate] = useState("");
  const [reported, setReported] = useState("");
  const [desc, setDesc] = useState("");
  const [consumptions, setConsumptions] = useState<Record<string, number>>({});
  const latest = useRef(0);
  const load = (preserve = true) => {
    const sequence = ++latest.current;
    return id
      ? apiFetch<{ workOrder: WorkOrderSummary }>(`/worker/tasks/${id}/execution`)
          .then((r) => {
            if (sequence !== latest.current) return;
            setOrder(r.workOrder);
            setConsumptions((old) =>
              Object.fromEntries(
                reservedParts(r.workOrder).map((x) => [
                  x.id,
                  Math.min(x.quantity, preserve ? (old[x.id] ?? 0) : 0),
                ]),
              ),
            );
            setError(null);
          })
          .catch((e) => {
            if (sequence === latest.current) setError(e);
          })
      : Promise.resolve();
  };
  useEffect(() => {
    setDesc("");
    setEstimate("");
    setReported("");
    setOrder(null);
    setError(null);
    void load(false);
    return () => {
      latest.current++;
    };
  }, [id]);
  async function action(name: "start" | "pause" | "resume" | "waiting-parts" | "complete") {
    if (!id) return;
    setBusy(true);
    setError(null);
    try {
      let body: Record<string, unknown> = {};
      if (name === "pause" || name === "waiting-parts") {
        const reason = window.prompt("请输入原因：");
        if (reason === null) return;
        if (!reason.trim()) throw new Error("请填写原因。");
        body = { reason: reason.trim(), workDescription: desc.trim() || reason.trim() };
      }
      if (name === "complete") {
        if (!desc.trim()) throw new Error("请先填写实际维修说明。");
        const summary = order
          ? reservedParts(order)
              .map(
                (p) =>
                  p.name +
                  " 使用 " +
                  (consumptions[p.id] ?? 0) +
                  p.unit +
                  "，释放 " +
                  (p.quantity - (consumptions[p.id] ?? 0)) +
                  p.unit,
              )
              .join("\n")
          : "";
        if (summary && !window.confirm("确认实际用量？\n" + summary)) return;
      }
      if (name === "complete")
        body = {
          workDescription: desc,
          workerReportedMinutes: reported ? Number(reported) : undefined,
          version: order?.version,
          consumptions: Object.entries(consumptions)
            .filter(([, quantity]) => quantity > 0)
            .map(([partId, quantity]) => ({ partId, quantity })),
        };
      else if (name === "start" || name === "resume")
        body = {
          workerEstimateMinutes: name === "start" && estimate ? Number(estimate) : undefined,
          workDescription: desc.trim() || undefined,
        };
      await apiFetch(`/worker/tasks/${id}/execution/${name}`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      await load();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  if (error && !order) return <ErrorBox error={error} />;
  if (!order) return <div className="loading-card">正在加载维修任务…</div>;
  const running = order.repairRecords?.some((r) => !r.endedAt);
  const paused = order.status === "IN_PROGRESS" && !running;
  return (
    <>
      <PageTitle
        eyebrow={order.workOrderNo}
        title={displayChineseText(order.title)}
        description={displayChineseText(order.repairType?.name) || "维修任务"}
        actions={
          <div>
            紧急程度 <StatusBadge status={order.priority} /> <StatusBadge status={order.status} />
          </div>
        }
      />
      <ErrorBox error={error} />
      <div className="detail-grid">
        <section className="panel">
          <div className="detail-info">
            {order.workerEstimateMinutes && (
              <Info label="师傅现场预估" value={order.workerEstimateMinutes + " 分钟"} />
            )}
            {order.workerReportedMinutes && (
              <Info label="师傅实报" value={order.workerReportedMinutes + " 分钟"} />
            )}
            <Info label="预计维修" value={`${order.estimatedDurationMinutes} 分钟`} />
            <Info
              label="系统计时"
              value={
                order.actualRepairDurationMinutes
                  ? `${order.actualRepairDurationMinutes} 分钟`
                  : "—"
              }
            />
            <Info label="预约开始" value={formatDate(order.repairPlan?.scheduledStartAt)} />
            <Info label="预约结束" value={formatDate(order.repairPlan?.scheduledEndAt)} />
          </div>
          <h2>维修地点与故障描述</h2>
          <strong>{locationText(order)}</strong>
          <p className="description-box">{displayChineseText(order.description)}</p>
          {order.requestLinks &&
            order.requestLinks.length > 1 &&
            order.requestLinks.map(({ request: r }) => (
              <p key={r.id}>
                {r.requestNo} · {displayChineseText(r.description)}
              </p>
            ))}
          <h2>维修执行</h2>
          {(["ASSIGNED", "SCHEDULED"].includes(order.status) || running) && (
            <div className="field-minutes">
              <label>
                {running ? "实际用时（分钟，选填）" : "现场预计（分钟，选填）"}
                <input
                  type="number"
                  min="1"
                  max="1440"
                  inputMode="numeric"
                  disabled={busy}
                  value={running ? reported : estimate}
                  onChange={(e) => (running ? setReported : setEstimate)(e.target.value)}
                  placeholder={
                    running
                      ? "留空使用系统计时"
                      : "计划 " + order.estimatedDurationMinutes + " 分钟"
                  }
                />
              </label>
              <div className="field-actions">
                {[15, 30, 45, 60, 90].map((m) => (
                  <button
                    type="button"
                    disabled={busy}
                    key={m}
                    onClick={() => (running ? setReported : setEstimate)(String(m))}
                  >
                    {m} 分
                  </button>
                ))}
              </div>
              <small>
                {running
                  ? "完工时填累计工时，含返工、扣除暂停。验收后按实报 70% 和计时 30% 更新学习样本。"
                  : "按现场判断填写，开工时记录，原预约保持不变。"}
              </small>
            </div>
          )}
          <label>
            维修说明
            <textarea
              disabled={["COMPLETED", "CLOSED"].includes(order.status)}
              placeholder="请记录现场检查情况、处理方法与结果"
              rows={5}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
            />
          </label>
          {order.partReservations?.some((item) => item.status === "RESERVED") && (
            <div className="consumption-box">
              <strong>本次实际使用配件</strong>
              <p>
                按实际用量填写。确认报告维修完成后，系统自动扣减在库数量、登记出库并释放未用预留，无需手动出库。数量不足时，请在下方申请追加。
              </p>
              {reservedParts(order).map((item) => (
                <label key={item.id} data-part-id={item.id}>
                  <span>
                    {item.name}
                    <small>
                      已预留 {item.quantity} {item.unit}
                    </small>
                  </span>
                  <input
                    type="number"
                    min="0"
                    max={item.quantity}
                    value={consumptions[item.id] ?? 0}
                    onChange={(e) =>
                      setConsumptions({
                        ...consumptions,
                        [item.id]: Math.max(
                          0,
                          Math.min(item.quantity, Math.floor(Number(e.target.value)) || 0),
                        ),
                      })
                    }
                  />
                </label>
              ))}
            </div>
          )}
          {["ASSIGNED", "SCHEDULED", "IN_PROGRESS", "WAITING_FOR_PARTS"].includes(order.status) && (
            <ExtraParts
              reserved={reservedParts(order)}
              key={order.id}
              id={order.id}
              refresh={() => void load()}
            />
          )}
          <div className="execution-actions">
            {["ASSIGNED", "SCHEDULED"].includes(order.status) && (
              <button
                className="primary-button"
                disabled={busy}
                onClick={() => void action("start")}
              >
                开始维修
              </button>
            )}
            {order.status === "IN_PROGRESS" && running && (
              <>
                <button
                  className="secondary-button"
                  disabled={busy}
                  onClick={() => void action("pause")}
                >
                  暂停
                </button>
                <button
                  className="secondary-button"
                  disabled={busy}
                  onClick={() => void action("waiting-parts")}
                >
                  等待配件
                </button>
                <button
                  className="primary-button"
                  disabled={busy}
                  onClick={() => void action("complete")}
                >
                  报告维修完成
                </button>
              </>
            )}
            {(paused || order.status === "WAITING_FOR_PARTS") && (
              <button
                className="primary-button"
                disabled={busy}
                onClick={() => void action("resume")}
              >
                恢复维修
              </button>
            )}
            {order.status === "COMPLETED" && (
              <div className="success-box">已报告完成，等待管理员现场验收。</div>
            )}
            {order.status === "CLOSED" && (
              <div className="success-box">管理员已验收通过，任务已关闭。</div>
            )}
          </div>
          <h2>维修记录</h2>
          <div className="simple-rows">
            {order.repairRecords?.map((r) => (
              <div key={r.id}>
                <strong>{displayChineseText(r.result)}</strong>
                <span>{displayChineseText(r.workDescription)}</span>
                <small>
                  {formatDate(r.startedAt)} → {formatDate(r.endedAt)} · {r.actualRepairMinutes ?? 0}{" "}
                  分钟
                </small>
              </div>
            ))}
          </div>
        </section>
        <aside className="panel">
          <h2>任务状态</h2>
          <div className="timeline">
            {order.statusHistory?.map((h) => (
              <div className="timeline-item" key={h.id}>
                <span />
                <div>
                  <strong>{statusLabel[h.toStatus] ?? h.toStatus}</strong>
                  <small>{formatDate(h.createdAt)}</small>
                  {h.reason && <p>{displayChineseText(h.reason)}</p>}
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </>
  );
}
