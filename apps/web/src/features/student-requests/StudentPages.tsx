import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiFetch, reportUiError } from "../../app/api";
import { useAuth } from "../../app/auth";
import type { DuplicateCandidate, FormContext, MaintenanceRequest } from "../../app/types";
import {
  EmptyState,
  ErrorBox,
  Info,
  Metric,
  PageTitle,
  RequestRow,
  StatusBadge,
  displayChineseText,
  fileToBase64,
  formatDate,
  locationText,
  openAttachment,
  priorityLabel,
  statusLabel,
} from "../shared/page-ui";

export function StudentDashboardPage() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<MaintenanceRequest[]>([]);
  const [context, setContext] = useState<FormContext | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    Promise.all([
      apiFetch<{ requests: MaintenanceRequest[] }>("/requests/mine"),
      apiFetch<FormContext>("/reference/student-form"),
    ])
      .then(([a, b]) => {
        setRequests(a.requests);
        setContext(b);
      })
      .catch(setError);
  }, []);
  const counts = {
    open: requests.filter(
      (r) =>
        !["REJECTED", "CANCELLED"].includes(r.status) &&
        !r.workOrderLinks?.some((l) => l.workOrder.status === "CLOSED"),
    ).length,
    progress: requests.filter((r) =>
      r.workOrderLinks?.some((l) =>
        ["ASSIGNED", "SCHEDULED", "IN_PROGRESS", "WAITING_FOR_PARTS", "COMPLETED"].includes(
          l.workOrder.status,
        ),
      ),
    ).length,
    closed: requests.filter((r) => r.workOrderLinks?.some((l) => l.workOrder.status === "CLOSED"))
      .length,
  };
  return (
    <>
      <div className="welcome-banner">
        <div>
          <span className="eyebrow">Student Service</span>
          <h1>你好，{user?.displayName}！</h1>
          <p>DormFix 为你提供便捷的宿舍报修服务。发现问题，随时报修，并透明查看维修进度。</p>
          <div className="banner-location">
            {context
              ? `${context.occupancy.room.dormitory.name} · ${context.occupancy.room.floor.floorNumber}楼 · ${context.occupancy.room.roomNumber}室`
              : "正在读取住宿信息…"}
          </div>
        </div>
        <Link className="banner-cta" to="/student/requests/new">
          <span>＋</span>
          <div>
            <strong>新建报修</strong>
            <small>快速提交宿舍问题</small>
          </div>
          <b>›</b>
        </Link>
      </div>
      <ErrorBox error={error} />
      <div className="metric-grid">
        <Metric label="进行中的申请" value={counts.open} note="等待受理或处理" tone="orange" />
        <Metric label="维修处理中" value={counts.progress} note="已有维修任务" tone="blue" />
        <Metric label="已完成" value={counts.closed} note="通过管理员验收" tone="green" />
        <Metric label="累计申请" value={requests.length} note="我的全部记录" tone="purple" />
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>最近报修记录</h2>
            <p>查看最近提交的宿舍问题及当前进度。</p>
          </div>
          <Link to="/student/requests">查看全部 ›</Link>
        </div>
        {requests.length ? (
          <div className="record-list">
            {requests.slice(0, 5).map((r) => (
              <RequestRow key={r.id} item={r} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="还没有报修记录"
            body="遇到宿舍设施问题时，可以从这里提交第一条报修。"
            action={
              <Link className="primary-button small" to="/student/requests/new">
                新建报修
              </Link>
            }
          />
        )}
      </section>
    </>
  );
}

export function StudentRequestsPage() {
  const [items, setItems] = useState<MaintenanceRequest[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<unknown>(null);
  const load = () =>
    apiFetch<{ requests: MaintenanceRequest[] }>("/requests/mine")
      .then((r) => setItems(r.requests))
      .catch(setError);
  useEffect(() => {
    void load();
  }, []);
  const filtered = items.filter((i) =>
    `${i.requestNo} ${i.title} ${i.description}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <>
      <PageTitle
        eyebrow="My Requests"
        title="我的报修"
        description="查看本人提交的维修申请、关联工单与处理状态。"
        actions={
          <Link className="primary-button" to="/student/requests/new">
            ＋ 新建报修
          </Link>
        }
      />
      <ErrorBox error={error} />
      <section className="panel">
        <div className="toolbar">
          <input
            className="search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索报修编号、问题描述…"
          />
          <span>共 {filtered.length} 条</span>
        </div>
        {filtered.length ? (
          <div className="record-list">
            {filtered.map((i) => (
              <RequestRow key={i.id} item={i} />
            ))}
          </div>
        ) : (
          <EmptyState title="没有匹配的报修" body="可以调整搜索条件，或者创建一条新的维修申请。" />
        )}
      </section>
    </>
  );
}

export function StudentNewRequestPage() {
  const navigate = useNavigate();
  const [context, setContext] = useState<FormContext | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateCandidate[]>([]);
  const [form, setForm] = useState({
    locationType: "room",
    publicAreaId: "",
    categoryId: "",
    repairTypeId: "",
    title: "",
    description: "",
    urgency: "MEDIUM",
    preferredDate: "",
    preferredStart: "",
    preferredEnd: "",
  });

  useEffect(() => {
    apiFetch<FormContext>("/reference/student-form").then(setContext).catch(setError);
  }, []);
  const category = context?.categories.find((c) => c.id === form.categoryId);
  const repairType = category?.repairTypes.find((r) => r.id === form.repairTypeId);

  useEffect(() => {
    if (form.locationType !== "public" || !form.publicAreaId || !form.repairTypeId) {
      setDuplicates([]);
      return;
    }
    const query = new URLSearchParams({
      publicAreaId: form.publicAreaId,
      repairTypeId: form.repairTypeId,
    });
    apiFetch<{ candidates: DuplicateCandidate[] }>(
      `/requests/duplicate-candidates?${query.toString()}`,
    )
      .then((result) => setDuplicates(result.candidates))
      .catch((error) => {
        setDuplicates([]);
        reportUiError(error);
      });
  }, [form.locationType, form.publicAreaId, form.repairTypeId]);

  function selectFiles(list: FileList | null) {
    const picked = Array.from(list ?? [])
      .filter(
        (file) =>
          ["image/png", "image/jpeg", "image/webp"].includes(file.type) &&
          file.size <= 5 * 1024 * 1024,
      )
      .slice(0, 5);
    setFiles(picked);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!context) return;
    setSaving(true);
    setError(null);
    try {
      const preferredStartAt =
        form.preferredDate && form.preferredStart
          ? new Date(`${form.preferredDate}T${form.preferredStart}:00`).toISOString()
          : undefined;
      const preferredEndAt =
        form.preferredDate && form.preferredEnd
          ? new Date(`${form.preferredDate}T${form.preferredEnd}:00`).toISOString()
          : undefined;
      const result = await apiFetch<{ request: MaintenanceRequest }>("/requests", {
        method: "POST",
        body: JSON.stringify({
          ...(form.locationType === "room"
            ? { roomId: context.occupancy.room.id }
            : { publicAreaId: form.publicAreaId }),
          categoryId: form.categoryId,
          repairTypeId: form.repairTypeId || undefined,
          title: form.title,
          description: form.description,
          reportedUrgency: form.urgency,
          preferredStartAt,
          preferredEndAt,
        }),
      });
      for (const file of files) {
        await apiFetch(`/attachments/request/${result.request.id}`, {
          method: "POST",
          body: JSON.stringify({
            originalName: file.name,
            mimeType: file.type,
            base64Data: await fileToBase64(file),
            kind: "REQUEST_EVIDENCE",
          }),
        });
      }
      navigate(`/student/requests/${result.request.id}`);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="New Request"
        title="新建报修"
        description="准确填写位置、类型和现场信息；公共区域会提示近 30 天同类开放申请。"
      />
      <ErrorBox error={error} />
      <form className="form-layout" onSubmit={submit}>
        <section className="panel form-panel">
          <FormSection no="1" title="问题位置" note="私人房间只能选择当前有效入住的房间。">
            <div className="choice-row">
              <button
                type="button"
                className={form.locationType === "room" ? "choice-card selected" : "choice-card"}
                onClick={() => setForm({ ...form, locationType: "room", publicAreaId: "" })}
              >
                <strong>我的宿舍</strong>
                <span>
                  {context
                    ? `${context.occupancy.room.dormitory.name} ${context.occupancy.room.roomNumber}室`
                    : "加载中…"}
                </span>
              </button>
              <button
                type="button"
                className={form.locationType === "public" ? "choice-card selected" : "choice-card"}
                onClick={() => setForm({ ...form, locationType: "public" })}
              >
                <strong>公共区域</strong>
                <span>走廊、公共卫生间等</span>
              </button>
            </div>
            {form.locationType === "public" && (
              <select
                required
                value={form.publicAreaId}
                onChange={(e) => setForm({ ...form, publicAreaId: e.target.value })}
              >
                <option value="">请选择公共区域</option>
                {context?.publicAreas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.floorNumber ? `${a.floorNumber}楼 · ` : ""}
                    {a.name}
                  </option>
                ))}
              </select>
            )}
          </FormSection>
          <FormSection no="2" title="问题类别" note="选择类别后可进一步指定具体维修类型。">
            <div className="field-grid">
              <label>
                维修类别
                <select
                  required
                  value={form.categoryId}
                  onChange={(e) =>
                    setForm({ ...form, categoryId: e.target.value, repairTypeId: "" })
                  }
                >
                  <option value="">请选择</option>
                  {context?.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                具体问题
                <select
                  required
                  value={form.repairTypeId}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      repairTypeId: e.target.value,
                      urgency:
                        category?.repairTypes.find((r) => r.id === e.target.value)
                          ?.defaultPriority ?? form.urgency,
                    })
                  }
                >
                  <option value="">请选择</option>
                  {category?.repairTypes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {repairType && (
              <div className="estimate-hint">
                历史动态预计维修时间：
                <strong>约 {repairType.estimatedDurationMinutes ?? "—"} 分钟</strong>
              </div>
            )}
            {duplicates.length > 0 && (
              <div className="duplicate-alert">
                <strong>发现 {duplicates.length} 条疑似重复报修</strong>
                <p>
                  同一公共区域近期已有相同维修类型的开放申请。你仍可继续提交，管理员会判断是否合并为同一维修任务。
                </p>
                {duplicates.map((item) => (
                  <div key={item.id}>
                    <span>{item.requestNo}</span>
                    <b>{item.title}</b>
                    <StatusBadge status={item.status} />
                  </div>
                ))}
              </div>
            )}
          </FormSection>
          <FormSection no="3" title="问题描述" note="描述具体故障现象，不需要自行判断专业原因。">
            <label>
              简短标题
              <input
                required
                maxLength={100}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="例如：卫生间水龙头持续漏水"
              />
            </label>
            <label>
              详细描述
              <textarea
                required
                rows={5}
                maxLength={800}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="说明什么时候发现、目前表现以及是否影响正常使用…"
              />
            </label>
            <label>
              你感受到的紧急程度
              <select
                value={form.urgency}
                onChange={(e) => setForm({ ...form, urgency: e.target.value })}
              >
                <option value="LOW">低</option>
                <option value="MEDIUM">中</option>
                <option value="HIGH">高</option>
                <option value="EMERGENCY">紧急</option>
              </select>
            </label>
          </FormSection>
          <FormSection
            no="4"
            title="现场图片"
            note="最多 5 张 PNG/JPEG/WebP，每张不超过 5 MB；图片仅对有权访问该报修的用户开放。"
          >
            <label className="upload-box">
              选择图片
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                onChange={(e) => selectFiles(e.target.files)}
              />
              <span>{files.length ? `已选择 ${files.length} 张` : "点击选择现场图片"}</span>
            </label>
            {files.length > 0 && (
              <div className="file-list">
                {files.map((file) => (
                  <div key={`${file.name}-${file.size}`}>
                    <strong>{file.name}</strong>
                    <small>{Math.round(file.size / 1024)} KB</small>
                  </div>
                ))}
              </div>
            )}
          </FormSection>
          <FormSection
            no="5"
            title="方便上门的时间"
            note="这是学生偏好时间，最终维修排期由管理员结合人员、技能和物料确认。"
          >
            <div className="field-grid three">
              <label>
                日期
                <input
                  type="date"
                  value={form.preferredDate}
                  onChange={(e) => setForm({ ...form, preferredDate: e.target.value })}
                />
              </label>
              <label>
                开始
                <input
                  type="time"
                  value={form.preferredStart}
                  onChange={(e) => setForm({ ...form, preferredStart: e.target.value })}
                />
              </label>
              <label>
                结束
                <input
                  type="time"
                  value={form.preferredEnd}
                  onChange={(e) => setForm({ ...form, preferredEnd: e.target.value })}
                />
              </label>
            </div>
          </FormSection>
          <div className="form-actions">
            <Link className="secondary-button" to="/student/requests">
              取消
            </Link>
            <button className="primary-button" disabled={saving || !context}>
              {saving ? "正在提交…" : "提交报修"}
            </button>
          </div>
        </section>
        <aside className="form-side">
          <div className="tip-card">
            <strong>报修小贴士</strong>
            <ol>
              <li>公共区域重复申请会保留独立编号，管理员可关联到同一 WorkOrder。</li>
              <li>上传清晰现场图片可减少往返确认。</li>
              <li>紧急安全风险仍应使用学校既有应急渠道。</li>
            </ol>
          </div>
          <div className="tip-card blue">
            <strong>Navi 可以帮你找功能</strong>
            <p>如果不确定下一步去哪里，可点击右下角 AI 按钮直接提问。</p>
          </div>
        </aside>
      </form>
    </>
  );
}

export function FormSection({
  no,
  title,
  note,
  children,
}: {
  no: string;
  title: string;
  note: string;
  children: ReactNode;
}) {
  return (
    <section className="form-section">
      <header>
        <span>{no}</span>
        <div>
          <strong>{title}</strong>
          <small>{note}</small>
        </div>
      </header>
      <div className="form-section-body">{children}</div>
    </section>
  );
}

export function StudentRequestDetailPage() {
  const { id } = useParams();
  const [item, setItem] = useState<MaintenanceRequest | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    if (id)
      apiFetch<{ request: MaintenanceRequest }>(`/requests/${id}`)
        .then((r) => setItem(r.request))
        .catch(setError);
  }, [id]);
  if (error) return <ErrorBox error={error} />;
  if (!item) return <div className="loading-card">正在加载报修详情…</div>;
  const wo = item.workOrderLinks?.[0]?.workOrder;
  return (
    <>
      <PageTitle
        eyebrow={item.requestNo}
        title={displayChineseText(item.title)}
        description={`${locationText(item)} · ${displayChineseText(item.category?.name) || "维修"}`}
        actions={<StatusBadge status={wo?.status ?? item.status} />}
      />
      <div className="detail-grid">
        <section className="panel">
          <h2>问题信息</h2>
          <div className="detail-info">
            <Info label="报修编号" value={item.requestNo} />
            <Info label="提交时间" value={formatDate(item.createdAt)} />
            <Info
              label="紧急程度"
              value={priorityLabel[item.reportedUrgency] ?? item.reportedUrgency}
            />
            <Info label="维修类型" value={item.repairType?.name ?? "待管理员确认"} />
          </div>
          <div className="description-box">{item.description}</div>
          {item.attachments?.length ? (
            <>
              <h2 className="section-gap">现场图片</h2>
              <div className="attachment-list">
                {item.attachments.map((attachment) => (
                  <button key={attachment.id} onClick={() => void openAttachment(attachment)}>
                    <span>▧</span>
                    <div>
                      <strong>{attachment.originalName}</strong>
                      <small>
                        {Math.round(attachment.sizeBytes / 1024)} KB ·{" "}
                        {formatDate(attachment.createdAt)}
                      </small>
                    </div>
                    <b>查看</b>
                  </button>
                ))}
              </div>
            </>
          ) : null}
          {item.rejectionReason && (
            <div className="error-box">驳回原因：{item.rejectionReason}</div>
          )}
          {wo && (
            <div className="linked-workorder">
              <strong>关联维修任务</strong>
              <span>{wo.workOrderNo}</span>
              <StatusBadge status={wo.status} />
              <small>
                预计 {wo.estimatedDurationMinutes ?? "—"} 分钟
                {wo.actualRepairDurationMinutes
                  ? ` · 实际 ${wo.actualRepairDurationMinutes} 分钟`
                  : ""}
              </small>
            </div>
          )}
        </section>
        <aside className="panel">
          <h2>处理进度</h2>
          <div className="timeline">
            {item.statusHistory?.length ? (
              item.statusHistory.map((h) => (
                <div className="timeline-item" key={h.id}>
                  <span />
                  <div>
                    <strong>{statusLabel[h.toStatus] ?? h.toStatus}</strong>
                    <small>{formatDate(h.createdAt)}</small>
                    {h.reason && <p>{displayChineseText(h.reason)}</p>}
                  </div>
                </div>
              ))
            ) : (
              <div className="timeline-item">
                <span />
                <div>
                  <strong>{statusLabel[item.status] ?? item.status}</strong>
                  <small>{formatDate(item.updatedAt)}</small>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
