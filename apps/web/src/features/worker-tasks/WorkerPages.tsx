import { useEffect, useState } from "react";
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
                  <p>{displayChineseText(w.repairType?.name)}</p>
                </div>
                <div className="work-meta">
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
  const filtered = tasks.filter((t) =>
    mode === "history"
      ? ["COMPLETED", "CLOSED"].includes(t.workOrder.status)
      : mode === "schedule"
        ? ["ASSIGNED", "SCHEDULED", "IN_PROGRESS", "WAITING_FOR_PARTS"].includes(t.workOrder.status)
        : true,
  );
  return (
    <>
      <PageTitle
        eyebrow="维修任务"
        title={mode === "history" ? "维修记录" : mode === "schedule" ? "日程安排" : "我的工单"}
        description="仅显示当前账号获授权的维修任务。"
      />
      <section className="panel">
        <div className="card-list">
          {filtered.map((t) => {
            const w = t.workOrder;
            return (
              <Link className="work-card" key={t.id} to={`/worker/tasks/${w.id}`}>
                <div>
                  <span className="wo-number">{w.workOrderNo}</span>
                  <h3>{displayChineseText(w.title)}</h3>
                  <p>
                    {displayChineseText(w.repairType?.category?.name)} ·{" "}
                    {displayChineseText(w.repairType?.name)}
                  </p>
                </div>
                <div className="work-meta">
                  <StatusBadge status={w.status} />
                  <small>{formatDate(t.scheduledStartAt ?? w.repairPlan?.scheduledStartAt)}</small>
                  <small>预计 {w.estimatedDurationMinutes} min</small>
                </div>
              </Link>
            );
          })}
        </div>
        {!filtered.length && (
          <EmptyState title="暂无任务" body="当前筛选条件下没有分配给你的维修任务。" />
        )}
      </section>
    </>
  );
}

export function WorkerTaskDetailPage() {
  const { id } = useParams();
  const [order, setOrder] = useState<WorkOrderSummary | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [desc, setDesc] = useState("已按维修规范完成现场处理。");
  const [consumptions, setConsumptions] = useState<Record<string, number>>({});
  const load = () =>
    id
      ? apiFetch<{ workOrder: WorkOrderSummary }>(`/worker/tasks/${id}/execution`)
          .then((r) => {
            setOrder(r.workOrder);
            setConsumptions(
              Object.fromEntries(
                (r.workOrder.partReservations ?? [])
                  .filter((x) => x.status === "RESERVED")
                  .map((x) => [x.stock.part.id, x.quantity]),
              ),
            );
          })
          .catch(setError)
      : Promise.resolve();
  useEffect(() => {
    void load();
  }, [id]);
  async function action(name: "start" | "pause" | "resume" | "waiting-parts" | "complete") {
    if (!id) return;
    setBusy(true);
    setError(null);
    try {
      let body: Record<string, unknown> = {};
      if (name === "pause" || name === "waiting-parts")
        body = { reason: window.prompt("请输入原因：") || "现场任务暂停。", workDescription: desc };
      if (name === "complete")
        body = {
          workDescription: desc,
          consumptions: Object.entries(consumptions)
            .filter(([, quantity]) => quantity > 0)
            .map(([partId, quantity]) => ({ partId, quantity })),
        };
      else if (name === "start" || name === "resume") body = { workDescription: desc };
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
  return (
    <>
      <PageTitle
        eyebrow={order.workOrderNo}
        title={displayChineseText(order.title)}
        description={displayChineseText(order.repairType?.name) || "维修任务"}
        actions={<StatusBadge status={order.status} />}
      />
      <ErrorBox error={error} />
      <div className="detail-grid">
        <section className="panel">
          <div className="detail-info">
            <Info label="预计维修" value={`${order.estimatedDurationMinutes} 分钟`} />
            <Info
              label="实际累计"
              value={
                order.actualRepairDurationMinutes
                  ? `${order.actualRepairDurationMinutes} 分钟`
                  : "—"
              }
            />
            <Info label="预约开始" value={formatDate(order.repairPlan?.scheduledStartAt)} />
            <Info label="预约结束" value={formatDate(order.repairPlan?.scheduledEndAt)} />
          </div>
          <h2>维修执行</h2>
          <label>
            维修说明
            <textarea rows={5} value={desc} onChange={(e) => setDesc(e.target.value)} />
          </label>
          {order.partReservations?.some((item) => item.status === "RESERVED") && (
            <div className="consumption-box">
              <strong>本次实际使用配件</strong>
              <p>默认填入已预留数量；如现场未使用，可改为 0，系统会释放未消耗预留。</p>
              {order.partReservations
                .filter((item) => item.status === "RESERVED")
                .map((item) => (
                  <label key={item.id}>
                    <span>
                      {item.stock.part.name}
                      <small>已预留 {item.quantity}</small>
                    </span>
                    <input
                      type="number"
                      min="0"
                      max={item.quantity}
                      value={consumptions[item.stock.part.id] ?? 0}
                      onChange={(e) =>
                        setConsumptions({
                          ...consumptions,
                          [item.stock.part.id]: Math.max(
                            0,
                            Math.min(item.quantity, Number(e.target.value) || 0),
                          ),
                        })
                      }
                    />
                  </label>
                ))}
            </div>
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
            {order.status === "IN_PROGRESS" && (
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
            {order.status === "WAITING_FOR_PARTS" && (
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
