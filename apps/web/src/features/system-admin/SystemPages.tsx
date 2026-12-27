import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch, reportUiError } from "../../app/api";
import { useAuth } from "../../app/auth";
import type { AnalyticsSummary, OperationalIssue } from "../../app/types";
import {
  EmptyState,
  ErrorBox,
  Info,
  Metric,
  PageTitle,
  displayChineseText,
  formatDate,
} from "../shared/page-ui";

export function AdminOperationsPage() {
  const { user } = useAuth();
  const [issues, setIssues] = useState<OperationalIssue[]>([]);
  const [busy, setBusy] = useState(false);
  const load = () =>
    apiFetch<{ issues: OperationalIssue[] }>("/admin/operations/exceptions")
      .then((r) => setIssues(r.issues))
      .catch(reportUiError);
  useEffect(() => {
    void load();
  }, []);
  async function scan() {
    setBusy(true);
    try {
      await apiFetch("/admin/operations/scan", { method: "POST", body: "{}" });
      await load();
    } catch (error) {
      reportUiError(error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageTitle
        eyebrow="Operational Control"
        title="异常与超时任务"
        description="识别超期、错过预约、等待配件与待验收积压。"
        actions={
          <button className="primary-button" disabled={busy} onClick={() => void scan()}>
            {busy ? "扫描中…" : "立即扫描"}
          </button>
        }
      />
      <section className="panel">
        <div className="issue-list large">
          {issues.map((i) => (
            <Link
              key={i.key}
              to={user?.role === "SYSTEM_ADMIN" ? "/system/operations" : i.route}
              aria-label={
                user?.role === "SYSTEM_ADMIN"
                  ? `${i.title}；业务工单详情仅宿舍管理员可访问`
                  : i.title
              }
            >
              <span className={`severity ${i.severity.toLowerCase()}`}>
                {displayChineseText(i.severity)}
              </span>
              <div>
                <strong>{displayChineseText(i.title)}</strong>
                <p>{displayChineseText(i.message)}</p>
                <small>
                  {i.workOrderNo} · {displayChineseText(i.type)}
                </small>
              </div>
              <b>{user?.role === "SYSTEM_ADMIN" ? "—" : "›"}</b>
            </Link>
          ))}
        </div>
        {!issues.length && (
          <EmptyState
            title="当前没有异常任务"
            body="系统未发现超期、错过预约、长时间等待配件或验收积压。"
          />
        )}
      </section>
    </>
  );
}

export function AdminIntegrationsPage() {
  type Overview = { counts: Record<string, number>; lastJobs?: Array<Record<string, unknown>> };
  const [overview, setOverview] = useState<Overview>({ counts: {} });
  const [jobs, setJobs] = useState<Array<Record<string, unknown>>>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const load = () =>
    Promise.all([
      apiFetch<{ overview: Overview }>("/admin/integrations/overview"),
      apiFetch<{ jobs: Array<Record<string, unknown>> }>("/admin/integrations/jobs"),
    ])
      .then(([a, b]) => {
        setOverview(a.overview);
        setJobs(b.jobs);
      })
      .catch(reportUiError);
  useEffect(() => {
    void load();
  }, []);
  async function sync(system: string) {
    setBusy(system);
    try {
      await apiFetch(`/admin/integrations/${system}/sync`, {
        method: "POST",
        body: JSON.stringify({ syncType: "FULL" }),
      });
      await load();
    } catch (error) {
      reportUiError(error);
    } finally {
      setBusy(null);
    }
  }
  return (
    <>
      <PageTitle
        eyebrow="External Systems"
        title="外部系统同步"
        description="同步住宿、人员技能、排班和配件目录。模拟库存仅在新建库存记录时设置初始数量，重复同步保留实际库存。"
      />
      <div className="integration-grid">
        {["HOUSING", "STAFF", "CALENDAR", "INVENTORY"].map((s) => (
          <article className="integration-card" key={s}>
            <span>{s.slice(0, 1)}</span>
            <div>
              <strong>{displayChineseText(s)}</strong>
              <small>
                {displayChineseText("Mock Adapter")} · {displayChineseText("FULL Sync")}
              </small>
            </div>
            <button disabled={busy === s} onClick={() => void sync(s)}>
              {busy === s ? "同步中…" : "立即同步"}
            </button>
          </article>
        ))}
      </div>
      <section className="panel">
        <h2>本地投影概况</h2>
        <div className="detail-info four">
          {Object.entries(overview.counts).map(([k, v]) => (
            <Info key={k} label={displayChineseText(k)} value={String(v)} />
          ))}
        </div>
        <h2>最近同步任务</h2>
        <div className="simple-rows">
          {jobs.slice(0, 8).map((j, i) => (
            <div key={String(j.id ?? i)}>
              <strong>{displayChineseText(String(j.externalSystem ?? "SYNC"))}</strong>
              <span>{displayChineseText(String(j.status ?? ""))}</span>
              <small>{formatDate(typeof j.startedAt === "string" ? j.startedAt : null)}</small>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

export function AdminAuditPage() {
  const [page, setPage] = useState(1),
    [pages, setPages] = useState(1),
    [action, setAction] = useState("");
  const [events, setEvents] = useState<Array<Record<string, unknown>>>([]);
  useEffect(() => {
    apiFetch<{
      totalPages: number;
      items?: Array<Record<string, unknown>>;
      events?: Array<Record<string, unknown>>;
    }>("/admin/audit-events?limit=25&page=" + page + "&action=" + encodeURIComponent(action))
      .then((r) => {
        setEvents(r.items ?? r.events ?? []);
        setPages(r.totalPages);
      })
      .catch(reportUiError);
  }, [page, action]);
  return (
    <>
      <PageTitle
        eyebrow="Audit Trail"
        title="审计日志"
        description="关键派工、维修、验收、认证和 Navi 行为均可追踪。"
      />
      <section className="panel">
        <div className="execution-actions">
          <button
            className="secondary-button"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            上一页
          </button>
          {page} / {pages}
          <button
            className="secondary-button"
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}
          >
            下一页
          </button>
          {action && (
            <button
              className="secondary-button"
              onClick={() => {
                setPage(1);
                setAction("");
              }}
            >
              清除筛选 · {displayChineseText(action)}
            </button>
          )}
        </div>
        <div className="simple-rows audit">
          {events.map((e, i) => (
            <div key={String(e.id ?? i)}>
              <details>
                <summary>{displayChineseText(String(e.action ?? "EVENT"))}</summary>
                <p>
                  {String((e.actor as { displayName?: string })?.displayName ?? "系统")} ·{" "}
                  {String(e.entityId)}
                </p>
                <button
                  className="secondary-button small"
                  onClick={() => {
                    setPage(1);
                    setAction(String(e.action));
                  }}
                >
                  只看此操作
                </button>
              </details>
              <span>
                {displayChineseText(String(e.entityType ?? ""))} ·{" "}
                {String(e.entityId ?? "").slice(0, 12)}
              </span>
              <small>{formatDate(typeof e.createdAt === "string" ? e.createdAt : null)}</small>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

export function AdminAnalyticsPage() {
  const [keyword, setKeyword] = useState("");
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    apiFetch<{ summary: AnalyticsSummary }>("/admin/analytics/summary")
      .then((r) => setSummary(r.summary))
      .catch(setError);
  }, []);
  if (error) return <ErrorBox error={error} />;
  if (!summary) return <div className="loading-card">正在计算维修统计…</div>;
  const maxCategory = Math.max(1, ...Object.values(summary.categoryCounts));
  return (
    <>
      <PageTitle
        eyebrow="Service Analytics"
        title="数据统计"
        description="基于当前课程原型数据展示工单结构、维修时长与动态估计学习情况。"
      />
      <div className="metric-grid">
        <Metric
          label="累计报修"
          value={summary.totals.requests}
          note="学生提交的申请"
          tone="orange"
        />
        <Metric
          label="维修工单"
          value={summary.totals.workOrders}
          note={`活跃 ${summary.totals.active}`}
          tone="blue"
        />
        <Metric
          label="已关闭"
          value={summary.totals.closed}
          note={`按时率 ${summary.quality.onTimeClosureRate}%`}
          tone="green"
        />
        <Metric
          label="估计平均误差"
          value={`${summary.quality.meanAbsoluteEstimateErrorMinutes} 分钟`}
          note={`已关闭样本 ${summary.quality.sampleCount} · 平均实际 ${summary.quality.averageActualRepairMinutes} 分钟`}
          tone="purple"
        />
      </div>
      <div className="dashboard-columns">
        <section className="panel">
          <h2>问题类别分布</h2>
          <div className="bar-list">
            {Object.entries(summary.categoryCounts).map(([name, value]) => (
              <div key={name}>
                <span>{name}</span>
                <div>
                  <i style={{ width: `${Math.max(8, (value / maxCategory) * 100)}%` }} />
                </div>
                <b>{value}</b>
              </div>
            ))}
          </div>
        </section>
        <section className="panel">
          <h2>动态维修时间学习</h2>
          <input
            type="search"
            placeholder="查找类别或故障"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <div className="profile-list">
            {summary.learnedProfiles
              .filter((p) => (p.category + p.repairType).includes(keyword.trim()))
              .map((profile) => (
                <div key={`${profile.category}-${profile.repairType}`}>
                  <div>
                    <strong>{profile.repairType}</strong>
                    <small>
                      {profile.category} · {profile.sampleCount ? "动态估时" : "初始估时"} · 样本{" "}
                      {profile.sampleCount}
                    </small>
                  </div>
                  <span>
                    {profile.initialEstimateMinutes} → <b>{profile.currentEstimateMinutes} 分钟</b>
                  </span>
                </div>
              ))}
          </div>
        </section>
      </div>
    </>
  );
}

export function SystemAdminDashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [issues, setIssues] = useState<OperationalIssue[]>([]);
  const [mappingCount, setMappingCount] = useState(0);
  const [auditCount, setAuditCount] = useState(0);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<{ summary: AnalyticsSummary }>("/admin/analytics/summary"),
      apiFetch<{ issues: OperationalIssue[] }>("/admin/operations/exceptions"),
      apiFetch<{ overview: { counts: Record<string, number> } }>("/admin/integrations/overview"),
      apiFetch<{ total: number }>("/admin/audit-events?limit=1"),
    ])
      .then(([analytics, operations, integrations, audit]) => {
        setSummary(analytics.summary);
        setIssues(operations.issues);
        setMappingCount(integrations.overview.counts.externalMappings ?? 0);
        setAuditCount(audit.total);
      })
      .catch(setError);
  }, []);

  return (
    <>
      <div className="welcome-banner admin">
        <div>
          <span className="eyebrow">系统管理</span>
          <h1>您好，{user?.displayName}！</h1>
          <p>查看平台运行、外部系统同步、统计与审计；业务受理和派工由后勤管理员负责。</p>
        </div>
        <Link className="banner-cta" to="/system/integrations">
          <span>↻</span>
          <div>
            <strong>检查外部同步</strong>
            <small>维护平台数据投影</small>
          </div>
          <b>›</b>
        </Link>
      </div>
      <ErrorBox error={error} />
      <div className="metric-grid">
        <Metric label="外部映射" value={mappingCount} note="已关联的外部数据" tone="blue" />
        <Metric label="运行异常" value={issues.length} note="需检查的平台事件" tone="orange" />
        <Metric label="审计事件" value={auditCount} note="可追溯操作" tone="purple" />
        <Metric
          label="已关闭工单"
          value={summary?.totals.closed ?? "—"}
          note="只读运行统计"
          tone="green"
        />
      </div>
      <div className="dashboard-columns">
        <section className="panel">
          <h2>系统管理员职责</h2>
          <div className="simple-rows">
            <div>
              <strong>外部集成</strong>
              <span>住宿、人员、排班与库存同步</span>
            </div>
            <div>
              <strong>平台运行</strong>
              <span>异常扫描与运行统计</span>
            </div>
            <div>
              <strong>审计追踪</strong>
              <span>查询关键操作与认证事件</span>
            </div>
          </div>
        </section>
        <aside className="panel">
          <h2>权限边界</h2>
          <p>系统管理员不受理学生报修、不创建工单，也不执行派工和验收。</p>
          <div className="page-actions">
            <Link className="secondary-button" to="/system/audit">
              查看审计日志
            </Link>
          </div>
        </aside>
      </div>
    </>
  );
}
