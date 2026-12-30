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
  openAttachment,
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
  const [pending, setPending] = useState<number>();
  useEffect(() => {
    let active = true;
    const refresh = () =>
      apiFetch<{ pendingCount: number }>("/inventory/alerts")
        .then((r) => {
          if (active) setPending(r.pendingCount);
        })
        .catch(reportUiError);
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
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
          <span className="eyebrow">运营中心</span>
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
      <Link className="approval-link" to="/admin/inventory?view=requests">
        <strong aria-live="polite">配件申请待审批 {pending ?? "…"} 份</strong>
        <span>查看审批 ›</span>
      </Link>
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
                  <span>{displayChineseText(o.title)}</span>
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
                  <span className={`severity ${i.severity.toLowerCase()}`}>
                    {displayChineseText(i.severity)}
                  </span>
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
  function matches(item: MaintenanceRequest) {
    const result = new Map<
      string,
      NonNullable<MaintenanceRequest["workOrderLinks"]>[number]["workOrder"]
    >();
    for (const other of items) {
      if (
        !item.repairType ||
        other.repairType?.id !== item.repairType.id ||
        !(item.publicArea?.id
          ? item.publicArea.id === other.publicArea?.id
          : item.room?.id && item.room.id === other.room?.id)
      )
        continue;
      for (const { workOrder: w } of other.workOrderLinks ?? [])
        if (
          ["CREATED", "ASSIGNED", "SCHEDULED", "IN_PROGRESS", "WAITING_FOR_PARTS"].includes(
            w.status,
          )
        )
          result.set(w.id, w);
    }
    return [...result.values()];
  }
  async function attach(item: MaintenanceRequest, id: string, no: string) {
    if (
      !window.confirm(
        "确认 " + item.requestNo + " 与 " + no + " 是同一故障？关联后沿用原派工和配件计划。",
      )
    )
      return;
    setBusy(item.id);
    setError(null);
    try {
      await apiFetch("/admin/work-orders/" + id + "/requests/" + item.id, { method: "POST" });
      navigate("/admin/work-orders/" + id);
    } catch (e) {
      setError(e);
      await load();
    } finally {
      setBusy(null);
    }
  }
  function duplicateCount(item: MaintenanceRequest) {
    if (item.repairType?.code?.endsWith("_OTHER")) return 0;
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
      const reason = decision === "REJECT" ? window.prompt("请输入驳回原因：")?.trim() : undefined;
      if (decision === "REJECT" && !reason) return;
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
    if (
      requests.length > 1 &&
      !window.confirm(
        "请确认以下申请属于同一故障，合并后共用一张工单：\n" +
          requests
            .map(
              (r) =>
                r.requestNo +
                " " +
                locationText(r) +
                " " +
                displayChineseText(r.title) +
                "：" +
                displayChineseText(r.description),
            )
            .join("\n"),
      )
    )
      return;
    setBusy("merge");
    setError(null);
    try {
      const result = await apiFetch<{ workOrder: WorkOrderSummary }>("/admin/work-orders", {
        method: "POST",
        body: JSON.stringify({
          requestIds: requests.map((item) => item.id),
          priority: highestPriority(requests),
          description:
            requests.length > 1
              ? requests.map((r) => r.requestNo + " " + r.description).join("\n")
              : undefined,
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
        description="公共区域同类申请可保留独立编号并合并到一张工单，避免重复派工。"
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
                        disabled={selectedItems.some(
                          (r) =>
                            r.room?.id !== i.room?.id ||
                            r.publicArea?.id !== i.publicArea?.id ||
                            r.repairType?.id !== i.repairType?.id,
                        )}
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
                    <strong>{displayChineseText(i.title)}</strong>
                    <small>
                      {i.category?.name} · {i.repairType?.name ?? "待确认类型"}
                      {i.attachments?.length ? ` · 📎${i.attachments.length}` : ""}
                    </small>
                    <details>
                      <summary>申请详情与图片</summary>
                      <p>{displayChineseText(i.description)}</p>
                      <p>
                        偏好上门：
                        {i.publicArea
                          ? "公共区域由管理员排期"
                          : i.preferredStartAt
                            ? formatDate(i.preferredStartAt) + " 至 " + formatDate(i.preferredEndAt)
                            : "未指定"}
                      </p>
                      {i.attachments?.map((a) => (
                        <button
                          key={a.id}
                          className="secondary-button small"
                          onClick={() => void openAttachment(a).catch(reportUiError)}
                        >
                          {a.originalName}
                        </button>
                      ))}
                    </details>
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
                      <>
                        <details
                          className="link-order"
                          open={matches(i).length > 0}
                          hidden={!matches(i).length}
                        >
                          <summary>可关联已有工单（{matches(i).length}）</summary>
                          {matches(i).map((w) => (
                            <div key={w.id}>
                              <Link target="_blank" to={"/admin/work-orders/" + w.id}>
                                {w.workOrderNo} · {statusLabel[w.status] ?? w.status}
                              </Link>
                              <button
                                disabled={!!busy}
                                onClick={() => void attach(i, w.id, w.workOrderNo)}
                              >
                                确认同一故障并关联
                              </button>
                            </div>
                          ))}
                        </details>
                        <button disabled={!!busy} onClick={() => void createFromRequests([i])}>
                          生成工单
                        </button>
                      </>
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
      `${o.workOrderNo} ${displayChineseText(o.title)}`.toLowerCase().includes(query.toLowerCase()),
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
                <h3>{displayChineseText(o.title)}</h3>
                <p>
                  {o.repairType?.category?.name} · {o.repairType?.name}
                </p>
              </div>
              <div className="work-meta">
                <StatusBadge status={o.status} />
                <small>预计 {o.estimatedDurationMinutes} 分钟</small>
                {o.actualRepairDurationMinutes && (
                  <small>实际 {o.actualRepairDurationMinutes} 分钟</small>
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
  const [priorityChoice, setPriorityChoice] = useState<{ id: string; value: string }>();
  const dispatchPriority =
    priorityChoice && priorityChoice.id === order?.id ? priorityChoice.value : order?.priority;
  const [partsDirty, setPartsDirty] = useState(false);
  const [planParts, setPlanParts] = useState<
    Array<{ partId: string; quantityRequired: number; required: boolean }>
  >([]);
  const [partQuery, setPartQuery] = useState("");
  const [partId, setPartId] = useState("");
  const [partQty, setPartQty] = useState(1);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [candidates, setCandidates] = useState<DispatchCandidate[]>([]);
  const [start, setStart] = useState(() => {
    const d = new Date(Date.now() + 86400000);
    d.setHours(9, 0, 0, 0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const load = () =>
    id
      ? Promise.all([
          apiFetch<{ workOrder: WorkOrderSummary }>(`/admin/work-orders/${id}`),
          apiFetch<{ parts: PartCatalogItem[] }>("/reference/parts"),
        ])
          .then(([a, b]) => {
            setOrder(a.workOrder);
            setPartsDirty(false);
            setCandidates([]);
            setPartQuery("");
            setPartId("");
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
  type Person = {
    workerProfileId: string;
    worker: { displayName: string };
    reason: string;
    local: boolean;
  };
  const [people, setPeople] = useState<Person[]>([]);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let current = true;
    setPeople([]);
    setNotice("");
    if (
      !order ||
      order.id !== id ||
      partsDirty ||
      !start ||
      !["CREATED", "ASSIGNED", "SCHEDULED"].includes(order.status)
    )
      return;
    if (!(Date.parse(start) > Date.now())) {
      setNotice("请选择未来的上门时间");
      return;
    }
    setNotice("正在查班…");
    const timer = setTimeout(() => {
      void apiFetch<{ workers: Person[] }>("/admin/work-orders/" + id + "/dispatch/roster", {
        method: "POST",
        body: JSON.stringify({ desiredStartAt: new Date(start).toISOString() }),
      })
        .then((r) => {
          if (current) {
            setPeople(r.workers);
            setNotice(
              r.workers.some((p) => !p.reason) ? "" : "暂无可派人员，请检查班次、时间和配件。",
            );
          }
        })
        .catch(() => {
          if (current) setNotice("查班失败，请重新选择时间或检查人员配置。");
        });
    }, 200);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [id, start, order, partsDirty]);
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
  async function assign(candidate: { workerProfileId: string; worker: { displayName: string } }) {
    const slot = Date.parse(start);
    if (!Number.isFinite(slot) || slot <= new Date().getTime())
      return setError(new Error("请选择未来的派工时间。"));
    if (
      order?.requestLinks?.some(
        ({ request: r }) =>
          !r.publicArea &&
          r.preferredStartAt &&
          r.preferredEndAt &&
          (slot < Date.parse(r.preferredStartAt) ||
            slot + 60000 * (order.scheduledDurationMinutes ?? order.estimatedDurationMinutes) >
              Date.parse(r.preferredEndAt)),
      ) &&
      !window.confirm("排期超出学生偏好时段，请确认已与学生协调。仍要继续吗？")
    )
      return;
    if (
      assignment &&
      !window.confirm("确认改派给" + candidate.worker.displayName + "？原维修人员将收到通知。")
    )
      return;
    setError(null);
    if (!id) return;
    setBusy(true);
    try {
      await apiFetch(`/admin/work-orders/${id}/dispatch/assignments`, {
        method: "POST",
        body: JSON.stringify({
          workerProfileId: candidate.workerProfileId,
          replaceAssignmentId: assignment?.id,
          priority: dispatchPriority,
          scheduledStartAt: new Date(start).toISOString(),
          notes: assignment ? "管理员已确认改派。" : "管理员已在派工页面确认派工。",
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
      result === "FAILED" ? window.prompt("请输入未通过原因：")?.trim() : "管理员现场核验通过。";
    if (!notes) return;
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
  function changeParts(change: Parameters<typeof setPlanParts>[0]) {
    setCandidates([]);
    setPartsDirty(true);
    setPlanParts(change);
  }
  function addPart() {
    if (!partId || partQty < 1) return;
    changeParts((current) => {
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
    setPartQuery("");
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
  const groupNames: Record<string, string> = {
    ELECTRICAL: "电气类",
    PLUMBING: "水暖类",
    HVAC: "空调类",
    DOOR: "门窗类",
    FURNITURE: "家具类",
    NETWORK: "网络类",
  };
  const groups = new Map<string, PartCatalogItem[]>();
  for (const p of parts) {
    const group = groupNames[p.category ?? ""] ?? "其他配件";
    if (!(group + p.name + p.code).toLowerCase().includes(partQuery.trim().toLowerCase())) continue;
    const list = groups.get(group) ?? [];
    list.push(p);
    groups.set(group, list);
  }
  const preferred = order.repairType?.category?.name;
  const suggestions: Record<string, string[]> = {
    ELECTRICAL_LIGHT_FAILURE: ["LED-9W", "SWITCH"],
    ELECTRICAL_SOCKET: ["SOCKET"],
    ELECTRICAL_SWITCH: ["SWITCH"],
    ELECTRICAL_POWER: ["FUSE-10A"],
    ELECTRICAL_FAN: ["FAN-CAP"],
    ELECTRICAL_WIRING: ["TAPE"],
    PLUMBING_FAUCET_LEAK: ["VALVE-CARTRIDGE", "GASKET"],
    PLUMBING_DRAIN: ["DRAIN"],
    PLUMBING_PIPE: ["GASKET"],
    PLUMBING_TOILET: ["FLUSH"],
    PLUMBING_SHOWER: ["SHOWER", "HOSE"],
    PLUMBING_SUPPLY: ["VALVE-CARTRIDGE"],
    HVAC_NOT_COOLING: ["AC-FILTER", "AC-SENSOR"],
    HVAC_HEATING: ["AC-SENSOR"],
    HVAC_DRIP: ["AC-DRAIN"],
    HVAC_NOISE: ["AC-PAD"],
    HVAC_START: ["AC-REMOTE", "BATTERY"],
    HVAC_REMOTE: ["AC-REMOTE", "BATTERY"],
    DOOR_GLASS: ["GLASS"],
    NETWORK_WIFI: ["AP"],
    DOOR_LOCK: ["LOCK"],
    DOOR_HINGE: ["HINGE", "ROLLER", "HANDLE"],
    DOOR_SCREEN: ["SCREEN"],
    FURNITURE_BED: ["BOLT", "BRACKET"],
    FURNITURE_DESK: ["FOOT", "BRACKET"],
    FURNITURE_CABINET: ["CABINET", "SLIDE"],
    FURNITURE_LADDER: ["RAIL", "BOLT"],
    NETWORK_OFFLINE: ["LAN", "RJ45"],
    NETWORK_PORT: ["MODULE", "PANEL"],
    NETWORK_SLOW: ["LAN", "COUPLER"],
  };
  const suggested = parts.filter((p) =>
    suggestions[order.repairType?.code ?? ""]?.includes(p.code.replace(/^PART-/, "")),
  );

  const unitOf = (part?: PartCatalogItem) =>
    !part?.unit || part.unit === "piece" ? "件" : part.unit;
  const assignment = order.assignments?.find((a) => a.status === "ACTIVE");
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
            {order.workerEstimateMinutes && (
              <Info label="师傅现场预估" value={order.workerEstimateMinutes + " 分钟"} />
            )}
            {order.workerReportedMinutes && (
              <Info label="师傅实报" value={order.workerReportedMinutes + " 分钟"} />
            )}
            <Info label="动态预计" value={`${order.estimatedDurationMinutes} 分钟`} />
            <Info
              label="系统计时"
              value={
                order.actualRepairDurationMinutes
                  ? `${order.actualRepairDurationMinutes} 分钟`
                  : "—"
              }
            />
            <Info label="目标完成" value={formatDate(order.targetCompletionAt)} />
          </div>
          <h2>{locationText(order)}</h2>
          {order.requestLinks?.map(({ request: r }) => (
            <article key={r.id}>
              <strong>
                {r.requestNo} · {displayChineseText(r.title)}
              </strong>
              <p>{displayChineseText(r.description)}</p>
              <p>
                偏好上门：
                {r.publicArea
                  ? "公共区域由管理员排期"
                  : r.preferredStartAt
                    ? formatDate(r.preferredStartAt) + " 至 " + formatDate(r.preferredEndAt)
                    : "未指定"}
              </p>
              {r.attachments?.map((a) => (
                <button
                  className="secondary-button small"
                  key={a.id}
                  onClick={() => void openAttachment(a).catch(reportUiError)}
                >
                  {a.originalName}
                </button>
              ))}
            </article>
          ))}
          {order.assignments
            ?.filter((a) => a.status === "REASSIGNED")
            .map((a) => (
              <p key={a.id}>原执行人：{a.workerProfile.user.displayName}（已改派）</p>
            ))}
          {Boolean(order.repairRecords?.length) && <h2>维修与用料记录</h2>}
          {order.repairRecords?.map((r) => (
            <article key={r.id}>
              <strong>
                {formatDate(r.startedAt)} 至 {formatDate(r.endedAt)} ·{" "}
                {displayChineseText(r.result)}
              </strong>
              <p>
                {displayChineseText(r.workDescription)} {displayChineseText(r.pauseReason)}
              </p>
              {r.partConsumptions?.map((p, i) => (
                <p key={i}>
                  {p.part.name} × {p.quantity}
                  {p.part.unit}
                </p>
              ))}
            </article>
          ))}
          {order.verifications?.map((v) => (
            <p key={v.id}>
              {formatDate(v.verifiedAt)} · {v.result === "PASSED" ? "验收通过" : "验收未通过"} ·{" "}
              {displayChineseText(v.notes)}
            </p>
          ))}
          <h2>维修计划</h2>
          <div className="description-box">
            {displayChineseText(order.description) || "暂无补充说明"}
          </div>
          <div className="planning-grid">
            <Info
              label="维修人员"
              value={
                assignment?.workerProfile.user.displayName ??
                order.assignments?.find((a) => a.status === "COMPLETED")?.workerProfile.user
                  .displayName ??
                "尚未派工"
              }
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
              {suggested.length > 0 && (
                <div className="stock-extra">
                  <strong>按故障推荐 · 点击选择后确认数量</strong>
                  <div className="execution-actions">
                    {suggested.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="secondary-button small"
                        disabled={busy}
                        onClick={() => {
                          setPartQuery("");
                          setPartId(p.id);
                          setPartQty(1);
                        }}
                      >
                        {p.name} · 可用 {p.quantityAvailable}
                        {unitOf(p)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <input
                type="search"
                aria-label="搜索配件"
                autoComplete="off"
                placeholder="按类别、名称或编号搜索配件"
                value={partQuery}
                onChange={(e) => {
                  setPartQuery(e.target.value);
                  setPartId("");
                }}
              />
              <div className="inline-form">
                <select
                  aria-label="选择配件"
                  value={partId}
                  onChange={(e) => setPartId(e.target.value)}
                >
                  <option value="">{groups.size ? "选择配件" : "未找到匹配配件"}</option>
                  {Array.from(groups)
                    .sort(([a], [b]) => Number(b === preferred) - Number(a === preferred))
                    .map(([name, list]) => (
                      <optgroup key={name} label={name === preferred ? name + " · 当前类别" : name}>
                        {list.map((part) => (
                          <option key={part.id} value={part.id}>
                            {part.name} · 可用 {part.quantityAvailable} {unitOf(part)}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                </select>
                <input
                  type="number"
                  min="1"
                  aria-label="添加数量"
                  value={partQty}
                  onChange={(e) => setPartQty(Math.max(1, Math.floor(Number(e.target.value)) || 1))}
                />
                <button
                  className="primary-button small"
                  disabled={busy || !partId}
                  type="button"
                  onClick={addPart}
                >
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
                          库存可用 {part?.quantityAvailable ?? 0} {unitOf(part)}
                          {item.quantityRequired > (part?.quantityAvailable ?? 0) && (
                            <b className="danger-link">
                              {" "}
                              · 缺 {item.quantityRequired - (part?.quantityAvailable ?? 0)}{" "}
                              {unitOf(part)}
                            </b>
                          )}
                        </small>
                      </div>
                      <input
                        type="number"
                        min="1"
                        aria-label={(part?.name ?? "配件") + "需求数量"}
                        value={item.quantityRequired}
                        onChange={(e) =>
                          changeParts((current) =>
                            current.map((row) =>
                              row.partId === item.partId
                                ? {
                                    ...row,
                                    quantityRequired: Math.max(
                                      1,
                                      Math.floor(Number(e.target.value)) || 1,
                                    ),
                                  }
                                : row,
                            ),
                          )
                        }
                      />
                      <button
                        className="danger-link"
                        onClick={() =>
                          changeParts((current) =>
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
          {["CREATED", "ASSIGNED", "SCHEDULED"].includes(order.status) && (
            <div className="dispatch-box">
              {partsDirty && <p role="status">配件计划已修改，请先保存再派工。</p>}
              <h3>{assignment ? "改派维修人员" : "直接派工"}</h3>
              <label className="dispatch-priority">
                派工紧急程度
                <select
                  value={dispatchPriority}
                  disabled={busy}
                  onChange={(e) => setPriorityChoice({ id: order.id, value: e.target.value })}
                >
                  {Object.entries(priorityLabel).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <small>
                  当前为「{priorityLabel[order.priority]}」，确认{assignment ? "改派" : "派工"}
                  时生效。目标完成时限从建单起算，紧急 2 小时、高 24 小时、中 48 小时、低 72 小时。
                </small>
              </label>
              <p>选择上门时间，直接点选当班师傅。本楼人员优先显示，多人可选时也可生成评分候选。</p>
              <div className="inline-form">
                <input
                  aria-label="派工上门时间"
                  type="datetime-local"
                  value={start}
                  disabled={busy}
                  onChange={(e) => {
                    setCandidates([]);
                    setStart(e.target.value);
                  }}
                />
                <button
                  className="primary-button small"
                  disabled={busy || !start || partsDirty}
                  onClick={() => void recommend()}
                >
                  生成候选
                </button>
              </div>
              <div className="field-actions" aria-live="polite">
                {notice}
                {!partsDirty &&
                  people.map((p) => (
                    <button
                      type="button"
                      className={p.reason ? "secondary-button" : "primary-button"}
                      key={p.workerProfileId}
                      disabled={busy || !!p.reason}
                      onClick={() => void assign(p)}
                    >
                      {p.reason ? "" : assignment ? "改派给" : "派给"}
                      {p.worker.displayName}
                      {p.local ? " · 本楼" : ""}
                      {p.reason ? " · " + p.reason : ""}
                    </button>
                  ))}
              </div>
              {!partsDirty &&
                candidates.map((c) => (
                  <div className="candidate-row" key={c.workerProfileId}>
                    <div>
                      <strong>
                        #{c.rank} {c.worker.displayName}
                      </strong>
                      <small>
                        技能 {c.skillScore} · 可用性 {c.availabilityScore} · 负载 {c.workloadScore}{" "}
                        · 位置 {c.locationScore} · 配件 {c.partsReadinessScore}
                      </small>
                      <p className="candidate-reason">{dispatchReason(c)}</p>
                    </div>
                    <b>{c.totalScore}</b>
                    <button
                      disabled={
                        !c.eligible || busy || assignment?.workerProfile.id === c.workerProfileId
                      }
                      onClick={() => void assign(c)}
                    >
                      {assignment?.workerProfile.id === c.workerProfileId
                        ? "当前人员"
                        : assignment
                          ? "确认改派"
                          : "确认派工"}
                    </button>
                  </div>
                ))}
            </div>
          )}
          {["COMPLETED", "PENDING_VERIFICATION"].includes(order.status) && (
            <div className="verification-box">
              <h3>管理员现场验收</h3>
              <p>只有管理员现场核验通过后工单才进入“已关闭”状态，未通过则回到“维修中”。</p>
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
