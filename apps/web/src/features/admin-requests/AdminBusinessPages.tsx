import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiFetch, reportUiError } from "../../app/api";
import { useAuth } from "../../app/auth";
import type {
  DispatchCandidate,
  MaintenanceRequest,
  OperationalIssue,
  PartCatalogItem,
  WorkOrderSummary,
} from "../../app/types";
import {
  EmptyState,
  ErrorBox,
  Info,
  Metric,
  PageTitle,
  StatusBadge,
  displayChineseText,
  formatDate,
  highestPriority,
  locationText,
  priorityLabel,
  statusLabel,
} from "../shared/page-ui";

function dispatchReason(candidate: DispatchCandidate) {
  const factors = [
    { label: "专业技能", score: candidate.skillScore },
    { label: "预约空闲", score: candidate.availabilityScore },
    { label: "当前负载", score: candidate.workloadScore },
    { label: "位置匹配", score: candidate.locationScore },
    { label: "配件准备", score: candidate.partsReadinessScore },
  ];
  const weak = factors.filter((factor) => factor.score < 80);
  if (!candidate.eligible) {
    const reasons = weak.map((factor) => {
      if (factor.label === "专业技能" && factor.score === 0) return "缺少必需专业技能";
      if (factor.label === "预约空闲" && factor.score === 0) return "预约时段不可用或存在冲突";
      if (factor.label === "配件准备" && factor.score === 0) return "必需配件尚未准备好";
      return `${factor.label}得分较低`;
    });
    return `暂不可派工：${reasons.length ? reasons.join("，") : "存在硬性条件限制"}。`;
  }
  if (!weak.length) {
    return `高分理由：${factors.map((factor) => `${factor.label}良好`).join("、")}。`;
  }
  return `综合理由：${factors
    .filter((factor) => factor.score >= 80)
    .map((factor) => `${factor.label}良好`)
    .join("、")}，${weak.map((factor) => `${factor.label}为 ${factor.score} 分`).join("，")}。`;
}

export function AdminDashboardPage() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<MaintenanceRequest[]>([]);
  const [orders, setOrders] = useState<WorkOrderSummary[]>([]);
  const [issues, setIssues] = useState<OperationalIssue[]>([]);
  useEffect(() => {
    Promise.all([
      apiFetch<{ requests: MaintenanceRequest[] }>("/admin/requests"),
      apiFetch<{ workOrders: WorkOrderSummary[] }>("/admin/work-orders"),
      apiFetch<{ issues: OperationalIssue[] }>("/admin/operations/exceptions"),
    ])
      .then(([a, b, c]) => {
        setRequests(a.requests);
        setOrders(b.workOrders);
        setIssues(c.issues);
      })
      .catch(reportUiError);
  }, []);
  return (
    <>
      <div className="welcome-banner admin">
        <div>
          <span className="eyebrow">Operations Center</span>
          <h1>您好，{user?.displayName}！</h1>
          <p>实时掌握报修审核、维修资源、现场验收与异常任务，保持校园维修流程可控可追踪。</p>
        </div>
        <Link className="banner-cta" to="/admin/requests">
          <span>▤</span>
          <div>
            <strong>处理待审核申请</strong>
            <small>当前 {requests.filter((r) => r.status === "SUBMITTED").length} 条待审核</small>
          </div>
          <b>›</b>
        </Link>
      </div>
      <div className="metric-grid">
        <Metric
          label="待审核"
          value={requests.filter((r) => r.status === "SUBMITTED").length}
          note="学生新提交"
          tone="orange"
        />
        <Metric
          label="处理中"
          value={
            orders.filter((o) =>
              ["ASSIGNED", "SCHEDULED", "IN_PROGRESS", "WAITING_FOR_PARTS"].includes(o.status),
            ).length
          }
          note="已有维修任务"
          tone="blue"
        />
        <Metric
          label="待验收"
          value={
            orders.filter((o) => ["COMPLETED", "PENDING_VERIFICATION"].includes(o.status)).length
          }
          note="等待现场核验"
          tone="green"
        />
        <Metric label="异常/超时" value={issues.length} note="需要管理员关注" tone="purple" />
      </div>
      <div className="dashboard-columns">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>最近维修工单</h2>
              <p>优先关注高优先级与即将超时任务。</p>
            </div>
            <Link to="/admin/work-orders">全部工单 ›</Link>
          </div>
          <div className="compact-list">
            {orders.slice(0, 6).map((o) => (
              <Link key={o.id} to={`/admin/work-orders/${o.id}`}>
                <div>
                  <strong>{o.workOrderNo}</strong>
                  <span>{o.title}</span>
                </div>
                <StatusBadge status={o.status} />
              </Link>
            ))}
          </div>
        </section>
        <aside className="panel">
          <div className="panel-heading">
            <div>
              <h2>异常提醒</h2>
              <p>来自运行时异常扫描。</p>
            </div>
            <Link to="/admin/operations">查看 ›</Link>
          </div>
          {issues.length ? (
            <div className="issue-list">
              {issues.slice(0, 4).map((i) => (
                <Link key={i.key} to={i.route}>
                  <span className={`severity ${i.severity.toLowerCase()}`}>{i.severity}</span>
                  <div>
                    <strong>{displayChineseText(i.title)}</strong>
                    <small>{i.workOrderNo}</small>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState title="当前无异常" body="没有发现超时、错过排期或等待验收积压。" />
          )}
        </aside>
      </div>
    </>
  );
}

export function AdminRequestsPage() {
  const [items, setItems] = useState<MaintenanceRequest[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const navigate = useNavigate();
  const load = () =>
    apiFetch<{ requests: MaintenanceRequest[] }>("/admin/requests")
      .then((r) => setItems(r.requests))
      .catch(setError);
  useEffect(() => {
    void load();
  }, []);
  const accepted = items.filter((item) => item.status === "ACCEPTED");
  function duplicateCount(item: MaintenanceRequest) {
    return accepted.filter(
      (other) =>
        other.id !== item.id &&
        item.publicArea?.id &&
        other.publicArea?.id === item.publicArea.id &&
        other.repairType?.id === item.repairType?.id,
    ).length;
  }
  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  async function review(item: MaintenanceRequest, decision: "ACCEPT" | "REJECT") {
    setBusy(item.id);
    setError(null);
    try {
      const repairTypeId = item.repairType?.id;
      if (decision === "ACCEPT" && !repairTypeId) {
        throw new Error("该申请尚未指定具体维修类型，请让学生补充后再受理。");
      }
      const reason =
        decision === "REJECT"
          ? window.prompt("请输入驳回原因：") || "信息不符合维修受理范围。"
          : undefined;
      await apiFetch(`/admin/requests/${item.id}/review`, {
        method: "PATCH",
        body: JSON.stringify({ decision, repairTypeId, reason }),
      });
      await load();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }
  async function createFromRequests(requests: MaintenanceRequest[]) {
    if (!requests.length) return;
    setBusy("merge");
    setError(null);
    try {
      const result = await apiFetch<{ workOrder: WorkOrderSummary }>("/admin/work-orders", {
        method: "POST",
        body: JSON.stringify({
          requestIds: requests.map((item) => item.id),
          priority: highestPriority(requests),
          title:
            requests.length > 1
              ? `${requests[0]?.repairType?.name ?? "公共区域"}统一维修任务`
              : requests[0]?.title,
          parts: [],
        }),
      });
      setSelected(new Set());
      navigate(`/admin/work-orders/${result.workOrder.id}`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }
  const selectedItems = items.filter((item) => selected.has(item.id));
  return (
    <>
      <PageTitle
        eyebrow="Request Review"
        title="报修审核"
        description="公共区域同类申请可保留独立编号并合并到一个 WorkOrder，避免重复派工。"
        actions={
          selectedItems.length > 1 ? (
            <button
              className="primary-button"
              disabled={busy === "merge"}
              onClick={() => void createFromRequests(selectedItems)}
            >
              合并生成工单（{selectedItems.length}）
            </button>
          ) : undefined
        }
      />
      <ErrorBox error={error} />
      <section className="panel">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>合并</th>
                <th>申请编号</th>
                <th>问题</th>
                <th>位置</th>
                <th>学生</th>
                <th>紧急程度</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id} className={selected.has(i.id) ? "selected-row" : ""}>
                  <td>
                    {i.status === "ACCEPTED" && (
                      <input
                        type="checkbox"
                        checked={selected.has(i.id)}
                        onChange={() => toggle(i.id)}
                        aria-label={`选择 ${i.requestNo}`}
                      />
                    )}
                  </td>
                  <td>
                    <b>{i.requestNo}</b>
                    <small>{formatDate(i.createdAt)}</small>
                  </td>
                  <td>
                    <strong>{i.title}</strong>
                    <small>
                      {i.category?.name} · {i.repairType?.name ?? "待确认类型"}
                      {i.attachments?.length ? ` · 📎${i.attachments.length}` : ""}
                    </small>
                    {duplicateCount(i) > 0 && (
                      <span className="duplicate-chip">疑似同故障 +{duplicateCount(i)}</span>
                    )}
                  </td>
                  <td>{locationText(i)}</td>
                  <td>{i.requester?.displayName ?? "—"}</td>
                  <td>
                    <StatusBadge status={i.reportedUrgency} />
                  </td>
                  <td>
                    <StatusBadge status={i.status} />
                  </td>
                  <td className="table-actions">
                    {i.status === "SUBMITTED" && (
                      <>
                        <button disabled={busy === i.id} onClick={() => void review(i, "ACCEPT")}>
                          受理
                        </button>
                        <button
                          className="danger-link"
                          disabled={busy === i.id}
                          onClick={() => void review(i, "REJECT")}
                        >
                          驳回
                        </button>
                      </>
                    )}
                    {i.status === "ACCEPTED" && (
                      <button disabled={busy === i.id} onClick={() => void createFromRequests([i])}>
                        生成工单
                      </button>
                    )}
                    {i.workOrderLinks?.[0] && (
                      <Link to={`/admin/work-orders/${i.workOrderLinks[0].workOrder.id}`}>
                        查看工单
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export function AdminWorkOrdersPage({ verificationOnly = false }: { verificationOnly?: boolean }) {
  const [orders, setOrders] = useState<WorkOrderSummary[]>([]);
  const [query, setQuery] = useState("");
  useEffect(() => {
    apiFetch<{ workOrders: WorkOrderSummary[] }>("/admin/work-orders")
      .then((r) => setOrders(r.workOrders))
      .catch(reportUiError);
  }, []);
  const filtered = orders.filter(
    (o) =>
      (!verificationOnly || ["COMPLETED", "PENDING_VERIFICATION"].includes(o.status)) &&
      `${o.workOrderNo} ${o.title}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <>
      <PageTitle
        eyebrow={verificationOnly ? "On-site Verification" : "Work Orders"}
        title={verificationOnly ? "现场验收" : "工单管理"}
        description={
          verificationOnly
            ? "维修人员报告完成后，由管理员现场核验结果。"
            : "查看维修任务、排期、执行与验收状态。"
        }
      />
      <section className="panel">
        <div className="toolbar">
          <input
            className="search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索工单号或问题…"
          />
          <span>共 {filtered.length} 条</span>
        </div>
        <div className="card-list">
          {filtered.map((o) => (
            <Link className="work-card" key={o.id} to={`/admin/work-orders/${o.id}`}>
              <div>
                <span className="wo-number">{o.workOrderNo}</span>
                <h3>{o.title}</h3>
                <p>
                  {o.repairType?.category?.name} · {o.repairType?.name}
                </p>
              </div>
              <div className="work-meta">
                <StatusBadge status={o.status} />
                <small>预计 {o.estimatedDurationMinutes} min</small>
                {o.actualRepairDurationMinutes && (
                  <small>实际 {o.actualRepairDurationMinutes} min</small>
                )}
              </div>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}

export function AdminWorkOrderDetailPage() {
  const { id } = useParams();
  const [order, setOrder] = useState<WorkOrderSummary | null>(null);
  const [parts, setParts] = useState<PartCatalogItem[]>([]);
  const [planParts, setPlanParts] = useState<
    Array<{ partId: string; quantityRequired: number; required: boolean }>
  >([]);
  const [partId, setPartId] = useState("");
  const [partQty, setPartQty] = useState(1);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [candidates, setCandidates] = useState<DispatchCandidate[]>([]);
  const [start, setStart] = useState(() => {
    const d = new Date(Date.now() + 86400000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const load = () =>
    id
      ? Promise.all([
          apiFetch<{ workOrder: WorkOrderSummary }>(`/admin/work-orders/${id}`),
          apiFetch<{ parts: PartCatalogItem[] }>("/reference/parts"),
        ])
          .then(([a, b]) => {
            setOrder(a.workOrder);
            setParts(b.parts);
            setPlanParts(
              (a.workOrder.partRequirements ?? []).map((item) => ({
                partId: item.part.id,
                quantityRequired: item.quantityRequired,
                required: item.required,
              })),
            );
          })
          .catch(setError)
      : Promise.resolve();
  useEffect(() => {
    void load();
  }, [id]);
  async function recommend() {
    if (!id) return;
    setBusy(true);
    setError(null);
    try {
      const r = await apiFetch<{ candidates: DispatchCandidate[] }>(
        `/admin/work-orders/${id}/dispatch/recommendations`,
        { method: "POST", body: JSON.stringify({ desiredStartAt: new Date(start).toISOString() }) },
      );
      setCandidates(r.candidates);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  async function assign(candidate: DispatchCandidate) {
    if (!id) return;
    setBusy(true);
    try {
      await apiFetch(`/admin/work-orders/${id}/dispatch/assignments`, {
        method: "POST",
        body: JSON.stringify({
          workerProfileId: candidate.workerProfileId,
          scheduledStartAt: new Date(start).toISOString(),
          notes: "Assigned from DormFix administrator UI.",
        }),
      });
      setCandidates([]);
      await load();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  async function verify(result: "PASSED" | "FAILED") {
    if (!id) return;
    const notes =
      result === "FAILED"
        ? window.prompt("请输入未通过原因：") || "现场核验未通过，需要继续维修。"
        : "管理员现场核验通过。";
    setBusy(true);
    try {
      await apiFetch(`/admin/work-orders/${id}/verification`, {
        method: "POST",
        body: JSON.stringify({ result, notes }),
      });
      await load();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  function addPart() {
    if (!partId || partQty < 1) return;
    setPlanParts((current) => {
      const existing = current.find((item) => item.partId === partId);
      return existing
        ? current.map((item) =>
            item.partId === partId
              ? { ...item, quantityRequired: item.quantityRequired + partQty }
              : item,
          )
        : [...current, { partId, quantityRequired: partQty, required: true }];
    });
    setPartId("");
    setPartQty(1);
  }
  async function saveParts() {
    if (!id) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/admin/work-orders/${id}/plan/parts`, {
        method: "PUT",
        body: JSON.stringify({ parts: planParts }),
      });
      await load();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  if (error && !order) return <ErrorBox error={error} />;
  if (!order) return <div className="loading-card">正在加载工单…</div>;
  const assignment =
    order.assignments?.find((a) => a.status === "ACTIVE") ?? order.assignments?.[0];
  return (
    <>
      <PageTitle
        eyebrow={order.workOrderNo}
        title={displayChineseText(order.title)}
        description={`${displayChineseText(order.repairType?.category?.name) || "维修"} · ${displayChineseText(order.repairType?.name)}`}
        actions={<StatusBadge status={order.status} />}
      />
      <ErrorBox error={error} />
      <div className="detail-grid wide">
        <section className="panel">
          <div className="detail-info four">
            <Info label="优先级" value={priorityLabel[order.priority] ?? order.priority} />
            <Info label="动态预计" value={`${order.estimatedDurationMinutes} min`} />
            <Info
              label="实际维修"
              value={
                order.actualRepairDurationMinutes ? `${order.actualRepairDurationMinutes} min` : "—"
              }
            />
            <Info label="目标完成" value={formatDate(order.targetCompletionAt)} />
          </div>
          <h2>维修计划</h2>
          <div className="description-box">
            {displayChineseText(order.description) || "暂无补充说明"}
          </div>
          <div className="planning-grid">
            <Info
              label="维修人员"
              value={assignment?.workerProfile.user.displayName ?? "尚未派工"}
            />
            <Info label="计划开始" value={formatDate(order.repairPlan?.scheduledStartAt)} />
            <Info label="计划结束" value={formatDate(order.repairPlan?.scheduledEndAt)} />
            <Info
              label="配件准备"
              value={order.repairPlan?.partsReady ? "已准备" : "库存不足/待确认"}
            />
          </div>
          {order.status === "CREATED" && !assignment && (
            <div className="materials-editor">
              <div className="panel-heading">
                <div>
                  <h3>维修配件计划</h3>
                  <p>派工前确认所需配件；库存不足时派工候选会被标记为不可用。</p>
                </div>
                <button
                  className="secondary-button small"
                  disabled={busy}
                  onClick={() => void saveParts()}
                >
                  保存配件计划
                </button>
              </div>
              <div className="inline-form">
                <select value={partId} onChange={(e) => setPartId(e.target.value)}>
                  <option value="">选择配件</option>
                  {parts.map((part) => (
                    <option key={part.id} value={part.id}>
                      {part.name} · 可用 {part.quantityAvailable} {part.unit}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  value={partQty}
                  onChange={(e) => setPartQty(Math.max(1, Number(e.target.value) || 1))}
                />
                <button type="button" onClick={addPart}>
                  添加
                </button>
              </div>
              <div className="material-list">
                {planParts.map((item) => {
                  const part = parts.find((p) => p.id === item.partId);
                  return (
                    <div key={item.partId}>
                      <div>
                        <strong>{part?.name ?? item.partId}</strong>
                        <small>
                          库存可用 {part?.quantityAvailable ?? 0} {part?.unit ?? ""}
                        </small>
                      </div>
                      <input
                        type="number"
                        min="1"
                        value={item.quantityRequired}
                        onChange={(e) =>
                          setPlanParts((current) =>
                            current.map((row) =>
                              row.partId === item.partId
                                ? {
                                    ...row,
                                    quantityRequired: Math.max(1, Number(e.target.value) || 1),
                                  }
                                : row,
                            ),
                          )
                        }
                      />
                      <button
                        className="danger-link"
                        onClick={() =>
                          setPlanParts((current) =>
                            current.filter((row) => row.partId !== item.partId),
                          )
                        }
                      >
                        移除
                      </button>
                    </div>
                  );
                })}
                {!planParts.length && (
                  <small className="muted-line">当前未要求特定配件，可直接保存空配件计划。</small>
                )}
              </div>
            </div>
          )}
          {["CREATED", "ASSIGNED", "SCHEDULED"].includes(order.status) && !assignment && (
            <div className="dispatch-box">
              <h3>派工建议</h3>
              <p>系统结合技能、可用时间、工作量、位置和配件准备情况生成候选人，管理员最终确认。</p>
              <div className="inline-form">
                <input
                  type="datetime-local"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
                <button
                  className="primary-button small"
                  disabled={busy}
                  onClick={() => void recommend()}
                >
                  生成候选
                </button>
              </div>
              {candidates.map((c) => (
                <div className="candidate-row" key={c.workerProfileId}>
                  <div>
                    <strong>
                      #{c.rank} {c.worker.displayName}
                    </strong>
                    <small>
                      技能 {c.skillScore} · 可用性 {c.availabilityScore} · 负载 {c.workloadScore} ·
                      位置 {c.locationScore} · 配件 {c.partsReadinessScore}
                    </small>
                    <p className="candidate-reason">{dispatchReason(c)}</p>
                  </div>
                  <b>{c.totalScore}</b>
                  <button disabled={!c.eligible || busy} onClick={() => void assign(c)}>
                    确认派工
                  </button>
                </div>
              ))}
            </div>
          )}
          {["COMPLETED", "PENDING_VERIFICATION"].includes(order.status) && (
            <div className="verification-box">
              <h3>管理员现场验收</h3>
              <p>只有管理员现场核验通过后工单才进入 CLOSED；未通过会返回 IN_PROGRESS。</p>
              <div>
                <button
                  className="secondary-button"
                  disabled={busy}
                  onClick={() => void verify("FAILED")}
                >
                  验收未通过
                </button>
                <button
                  className="primary-button"
                  disabled={busy}
                  onClick={() => void verify("PASSED")}
                >
                  验收通过并关闭
                </button>
              </div>
            </div>
          )}
        </section>
        <aside className="panel">
          <h2>状态时间线</h2>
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
