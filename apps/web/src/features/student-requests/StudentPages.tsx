import { preparePhoto } from "./preparePhoto";
import { draft, VisitTime } from "./RequestTools";
import { useRef } from "react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiFetch, errorMessage, reportUiError } from "../../app/api";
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
          <span className="eyebrow">学生服务</span>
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
    `${i.requestNo} ${displayChineseText(i.title)} ${displayChineseText(i.description)}`
      .toLowerCase()
      .includes(query.toLowerCase()),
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
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [createdId, setCreatedId] = useState("");
  const [fileWarning, setFileWarning] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateCandidate[]>([]);
  const [otherProblem, setOtherProblem] = useState("");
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

  const { user } = useAuth();
  const initial = useRef(form);
  const [loaded, setLoaded] = useState(false);
  const [notice, setNotice] = useState("");
  const key = user?.id + "-" + context?.occupancy.id;
  type Saved = { form: typeof form; files: File[]; otherProblem: string };
  useEffect(() => {
    let active = true;
    apiFetch<FormContext>("/reference/student-form")
      .then(async (c) => {
        if (!active) return;
        setContext(c);
        try {
          const saved = await draft<Saved>(user?.id + "-" + c.occupancy.id);
          if (active && saved) {
            setForm(saved.form);
            setFiles(saved.files);
            setOtherProblem(saved.otherProblem);
            setNotice("已恢复上次草稿，修改会自动保存。");
          }
        } catch {
          if (active) setNotice("浏览器无法读取草稿，请在离开前提交。");
        } finally {
          if (active) setLoaded(true);
        }
      })
      .catch(setError);
    return () => {
      active = false;
    };
  }, [user?.id]);
  useEffect(() => {
    if (!loaded || createdId) return;
    let active = true;
    const empty =
      !files.length && !otherProblem && JSON.stringify(form) === JSON.stringify(initial.current);
    draft(key, empty ? null : { form, files, otherProblem })
      .then(() => {
        if (active)
          setNotice((n) =>
            empty
              ? "本机自动保存草稿（含图片）"
              : n.startsWith("已恢复")
                ? n
                : "草稿已自动保存到本机",
          );
      })
      .catch(() => {
        if (active) setNotice("草稿保存失败，请检查浏览器存储空间。");
      });
    return () => {
      active = false;
    };
  }, [key, form, files, otherProblem, createdId, loaded]);
  function discard() {
    if (!window.confirm("清空本机草稿和已选图片？")) return;
    setForm(initial.current);
    setOtherProblem("");
    setFiles([]);
    setFileWarning("");
    setError(null);
    setNotice("");
  }
  const area = context?.publicAreas.find((a) => a.id === form.publicAreaId);
  const options = form.locationType === "room" ? context?.roomOptions : area?.options;
  const categories = options
    ? options.trades.flatMap((code) => {
        const c = context?.categories.find((cat) => cat.code === code);
        if (!c) return [];
        const repairTypes = c.repairTypes
          .filter((r) => options.codes.includes(r.code))
          .sort((a, b) => options.codes.indexOf(a.code) - options.codes.indexOf(b.code));
        return repairTypes.length ? [{ ...c, repairTypes }] : [];
      })
    : [];
  const category = categories.find((c) => c.id === form.categoryId);
  function changeLocation(locationType: string, publicAreaId = "") {
    if (locationType === form.locationType && publicAreaId === form.publicAreaId) return;
    setForm({
      ...form,
      locationType,
      publicAreaId,
      preferredDate: "",
      preferredStart: "",
      preferredEnd: "",
      categoryId: "",
      repairTypeId: "",
      urgency: "MEDIUM",
    });
    setOtherProblem("");
    setDuplicates([]);
    setError(null);
  }
  const shortcuts = categories
    .flatMap((c) =>
      c.repairTypes.filter((r) => !r.code.endsWith("_OTHER")).map((r, rank) => ({ c, r, rank })),
    )
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 6);

  const repairType = category?.repairTypes.find((r) => r.id === form.repairTypeId);
  const isOther = repairType?.code.endsWith("_OTHER") ?? false;

  useEffect(() => {
    if (isOther || form.locationType !== "public" || !form.publicAreaId || !form.repairTypeId) {
      setDuplicates([]);
      return;
    }
    let active = true;
    setDuplicates([]);
    const query = new URLSearchParams({
      publicAreaId: form.publicAreaId,
      repairTypeId: form.repairTypeId,
    });
    apiFetch<{ candidates: DuplicateCandidate[] }>(
      `/requests/duplicate-candidates?${query.toString()}`,
    )
      .then((result) => {
        if (active) setDuplicates(result.candidates);
      })
      .catch((error) => {
        if (!active) return;
        setDuplicates([]);
        reportUiError(error);
      });
    return () => {
      active = false;
    };
  }, [isOther, form.locationType, form.publicAreaId, form.repairTypeId]);

  async function selectFiles(list: FileList | null) {
    const incoming = Array.from(list ?? []);
    if (!incoming.length || processing || saving) return;
    setProcessing(true);
    const picked = [...files],
      warnings: string[] = [];
    for (const file of incoming) {
      try {
        if (picked.length >= 5) throw new Error("最多上传 5 张");
        picked.push(await preparePhoto(file));
      } catch (error) {
        warnings.push(
          file.name + "（" + (error instanceof Error ? error.message : "图片处理失败") + "）",
        );
      }
    }
    setProcessing(false);
    setFiles(picked);
    setFileWarning(warnings.length ? "以下图片未选入：" + warnings.join("、") : "");
  }

  async function upload(id: string, pending: File[]) {
    setSaving(true);
    setError(null);
    try {
      for (const original of pending) {
        const file = await preparePhoto(original);
        await apiFetch("/attachments/request/" + id, {
          method: "POST",
          body: JSON.stringify({
            originalName: file.name,
            mimeType: file.type,
            base64Data: await fileToBase64(file),
            kind: "REQUEST_EVIDENCE",
          }),
        });
        setFiles((current) => current.slice(1));
      }
      navigate("/student/requests/" + id, { replace: true });
    } catch (err) {
      setError(new Error("申请已创建，图片上传中断。" + errorMessage(err)));
    } finally {
      setSaving(false);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!context || saving || processing || createdId) return;
    const { preferredDate, preferredStart, preferredEnd } = form;
    if (form.locationType === "room" && (preferredDate || preferredStart || preferredEnd)) {
      if (!preferredDate || !preferredStart || !preferredEnd)
        return setError(new Error("请完整填写预约日期、开始和结束时间，或全部留空。"));
      if (preferredEnd <= preferredStart) return setError(new Error("结束时间必须晚于开始时间。"));
      if (new Date(preferredDate + "T" + preferredStart).getTime() <= Date.now())
        return setError(new Error("请选择未来的预约时间。"));
    }
    setSaving(true);
    setError(null);
    try {
      const preferredStartAt =
        form.locationType === "room" && form.preferredDate && form.preferredStart
          ? new Date(`${form.preferredDate}T${form.preferredStart}:00`).toISOString()
          : undefined;
      const preferredEndAt =
        form.locationType === "room" && form.preferredDate && form.preferredEnd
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
          title: isOther ? otherProblem.trim() : form.title,
          description: form.description,
          reportedUrgency: form.urgency,
          preferredStartAt,
          preferredEndAt,
        }),
      });
      setCreatedId(result.request.id);
      await draft(key, null).catch(() => setFileWarning("清理草稿失败，请勿重复提交。"));
      await upload(result.request.id, files);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  if (!loaded) return error ? <ErrorBox error={error} /> : <p>正在读取报修表单和草稿…</p>;
  if (createdId)
    return (
      <section className="panel">
        <h2>报修已提交</h2>
        <ErrorBox error={error} />
        <p>{saving ? "正在上传图片…" : "待上传：" + files.map((f) => f.name).join("、")}</p>
        {!saving && (
          <div className="execution-actions">
            <button className="primary-button" onClick={() => void upload(createdId, files)}>
              重试剩余图片
            </button>
            <Link className="secondary-button" to={"/student/requests/" + createdId}>
              跳过剩余图片，查看报修
            </Link>
          </div>
        )}
      </section>
    );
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
          <div className="draft-line">
            <span role="status">{notice}</span>
            <button
              disabled={saving || processing}
              type="button"
              className="text-button"
              onClick={discard}
            >
              清空草稿
            </button>
          </div>
          <FormSection no="1" title="问题位置" note="私人房间只能选择当前有效入住的房间。">
            <div className="choice-row">
              <button
                type="button"
                className={form.locationType === "room" ? "choice-card selected" : "choice-card"}
                onClick={() => changeLocation("room")}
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
                onClick={() => form.locationType !== "public" && changeLocation("public")}
              >
                <strong>公共区域</strong>
                <span>电梯间、走廊、公共卫生间、茶水间</span>
              </button>
            </div>
            {form.locationType === "public" && (
              <select
                required
                value={form.publicAreaId}
                onChange={(e) => changeLocation("public", e.target.value)}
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
          <FormSection
            no="2"
            title="问题类别"
            note={
              options
                ? "已按" +
                  (area?.name ?? "我的宿舍") +
                  "筛选，可直接点选常见问题，或在下方选择类别和“其他”。"
                : "请先选择具体公共区域。"
            }
          >
            {shortcuts.length > 0 && (
              <div className="location-shortcuts">
                {shortcuts.map(({ c, r }) => (
                  <button
                    key={r.id}
                    type="button"
                    className="secondary-button small"
                    aria-pressed={form.repairTypeId === r.id}
                    onClick={() => {
                      setOtherProblem("");
                      setForm({
                        ...form,
                        categoryId: c.id,
                        repairTypeId: r.id,
                        urgency: r.defaultPriority,
                      });
                    }}
                  >
                    {r.name}
                  </button>
                ))}
              </div>
            )}
            <div className="field-grid">
              <label>
                维修类别
                <select
                  required
                  disabled={!options}
                  value={form.categoryId}
                  onChange={(e) => {
                    setOtherProblem("");
                    setForm({
                      ...form,
                      categoryId: e.target.value,
                      repairTypeId: "",
                      urgency: "MEDIUM",
                    });
                  }}
                >
                  <option value="">请选择</option>
                  {categories.map((c) => (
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
                  disabled={!category}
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
                  {category?.repairTypes
                    .slice()
                    .sort(
                      (a, b) =>
                        Number(a.code.endsWith("_OTHER")) - Number(b.code.endsWith("_OTHER")),
                    )
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                        {r.code.endsWith("_OTHER") ? "（请填写）" : ""}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            {isOther && (
              <label>
                其他问题（将作为报修标题）
                <input
                  required
                  pattern=".*\S.*"
                  maxLength={100}
                  value={otherProblem}
                  onChange={(e) => setOtherProblem(e.target.value)}
                  placeholder="请填写具体故障，如浴室排气扇不转"
                />
              </label>
            )}
            {repairType && (
              <div className="estimate-hint">
                参考维修时长：
                <strong>约 {repairType.estimatedDurationMinutes ?? "—"} 分钟</strong>
              </div>
            )}
            {duplicates.length > 0 && (
              <div className="duplicate-alert">
                <strong>发现 {duplicates.length} 条疑似重复报修</strong>
                <p>
                  同一公共区域近期已有相同维修类型的开放申请。你仍可继续提交，管理员会判断是否合并为同一维修任务。
                </p>
                {duplicates.map((item, i) => (
                  <div key={item.createdAt + i}>
                    <b>{displayChineseText(item.title).replace(/\s*\[[\da-f]{8,}\]/gi, "")}</b>
                    <span>提交于 {formatDate(item.createdAt)}</span>
                    <span>{item.status}</span>
                  </div>
                ))}
              </div>
            )}
          </FormSection>
          <FormSection no="3" title="问题描述" note="描述具体故障现象，不需要自行判断专业原因。">
            {!isOther && (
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
            )}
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
            note="最多 5 张 PNG/JPEG/WebP，每张超过 5 MB 自动压缩；图片仅对有权访问该报修的用户开放。"
          >
            <div className="field-actions">
              <label className="photo-picker">
                从相册选择
                <input
                  type="file"
                  disabled={processing || saving}
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  onChange={(e) => {
                    void selectFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
              <label className="photo-picker">
                现场拍照
                <input
                  type="file"
                  disabled={processing || saving}
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    void selectFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            {processing && <p role="status">正在处理图片，请稍候…</p>}
            {fileWarning && (
              <div role="alert" className="error-box">
                {fileWarning}
              </div>
            )}
            {files.length > 0 && (
              <div className="file-list">
                <span role="status">已选择 {files.length} 张</span>
                {files.map((file, index) => (
                  <div key={index + "-" + file.name + "-" + file.size}>
                    <strong>
                      <PhotoPreview file={file} />
                      {file.name}
                    </strong>
                    <small>{Math.round(file.size / 1024)} KB</small>
                    <button
                      type="button"
                      className="text-button"
                      disabled={processing || saving}
                      onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
                    >
                      移除
                    </button>
                  </div>
                ))}
              </div>
            )}
          </FormSection>
          {form.locationType === "room" && (
            <FormSection
              no="5"
              title="方便上门的时间"
              note="选填。请选择未来的时段，时间按 5 分钟一档，可上下滚动或拖动。"
            >
              <VisitTime
                date={form.preferredDate}
                start={form.preferredStart}
                end={form.preferredEnd}
                change={(preferredDate, preferredStart, preferredEnd) =>
                  setForm({ ...form, preferredDate, preferredStart, preferredEnd })
                }
              />
            </FormSection>
          )}
          <div className="form-actions">
            <Link
              className="secondary-button"
              to="/student/requests"
              aria-disabled={processing}
              onClick={(e) => {
                if (processing) e.preventDefault();
              }}
            >
              保存并离开
            </Link>
            <button className="primary-button" disabled={saving || processing || !context}>
              {saving ? "正在提交…" : "提交报修"}
            </button>
          </div>
        </section>
        <aside className="form-side">
          <div className="tip-card">
            <strong>报修小贴士</strong>
            <ol>
              <li>公共区域重复申请会保留独立编号，管理员可关联到同一张工单。</li>
              <li>上传清晰现场图片可减少往返确认。</li>
              <li>紧急安全风险仍应使用学校既有应急渠道。</li>
            </ol>
          </div>
          <div className="tip-card blue">
            <strong>Navi 可以帮你找功能</strong>
            <p>如果不确定下一步去哪里，可点击右下角的助手按钮直接提问。</p>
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
  const [adding, setAdding] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<unknown>(null);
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
  const history = [
    ...(item.statusHistory ?? []),
    ...(wo?.statusHistory ?? []).map((h) => ({ ...h, reason: null })),
  ].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return (
    <>
      <PageTitle
        eyebrow={item.requestNo}
        title={displayChineseText(item.title)}
        description={`${locationText(item)} · ${displayChineseText(item.category?.name) || "维修"}`}
        actions={
          <div className="execution-actions">
            <StatusBadge status={wo?.status ?? item.status} />
            {item.status === "SUBMITTED" && !wo && (
              <button
                className="secondary-button"
                disabled={cancelling}
                onClick={async () => {
                  if (!window.confirm("确认撤销这条报修？撤销后需重新提交。")) return;
                  setCancelling(true);
                  try {
                    await apiFetch("/requests/" + item.id + "/cancel", { method: "PATCH" });
                    setItem({ ...item, status: "CANCELLED" });
                    const r = await apiFetch<{ request: MaintenanceRequest }>(
                      "/requests/" + item.id,
                    );
                    setItem(r.request);
                  } catch (err) {
                    setCancelError(err);
                  } finally {
                    setCancelling(false);
                  }
                }}
              >
                撤销报修
              </button>
            )}
          </div>
        }
      />
      <ErrorBox error={cancelError} />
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
          <div className="description-box">{displayChineseText(item.description)}</div>
          {item.status === "SUBMITTED" && (item.attachments?.length ?? 0) < 5 && (
            <div>
              补传图片（超过 5 MB 自动压缩）
              <div className="field-actions">
                {[false, true].map((camera) => (
                  <label className="photo-picker" key={String(camera)}>
                    {camera ? "现场拍照" : "从相册选择"}
                    <input
                      type="file"
                      disabled={adding}
                      capture={camera ? "environment" : undefined}
                      accept={camera ? "image/*" : "image/png,image/jpeg,image/webp"}
                      onChange={async (e) => {
                        const original = e.target.files?.[0];
                        e.target.value = "";
                        if (!original) return;
                        setAdding(true);
                        setCancelError(null);
                        try {
                          const file = await preparePhoto(original);
                          await apiFetch("/attachments/request/" + item.id, {
                            method: "POST",
                            body: JSON.stringify({
                              originalName: file.name,
                              mimeType: file.type,
                              kind: "REQUEST_EVIDENCE",
                              base64Data: await fileToBase64(file),
                            }),
                          });
                          setItem(
                            (
                              await apiFetch<{ request: MaintenanceRequest }>(
                                "/requests/" + item.id,
                              )
                            ).request,
                          );
                        } catch (err) {
                          setCancelError(err);
                        } finally {
                          setAdding(false);
                        }
                      }}
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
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
            <div className="error-box">驳回原因：{displayChineseText(item.rejectionReason)}</div>
          )}
          {wo && (
            <div className="linked-workorder">
              <strong>关联维修任务</strong>
              <span>{wo.workOrderNo}</span>
              <StatusBadge status={wo.status} />
              <small>
                {wo.repairPlan?.scheduledStartAt && (
                  <>
                    预约：{formatDate(wo.repairPlan.scheduledStartAt)} 至{" "}
                    {formatDate(wo.repairPlan.scheduledEndAt)}
                    <br />
                  </>
                )}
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
            {history.length ? (
              history.map((h) => (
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

function PhotoPreview({ file }: { file: File }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return src ? (
    <img
      src={src}
      alt="现场照片预览"
      width="56"
      height="56"
      style={{ objectFit: "cover", verticalAlign: "middle", marginRight: 8, borderRadius: 8 }}
    />
  ) : null;
}
