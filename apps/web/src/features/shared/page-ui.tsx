import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ApiError, apiFetchBlob } from "../../app/api";
import type { AttachmentInfo, MaintenanceRequest } from "../../app/types";

export const priorityLabel: Record<string, string> = {
  EMERGENCY: "紧急",
  HIGH: "高",
  MEDIUM: "中",
  LOW: "低",
};
export const statusLabel: Record<string, string> = {
  SUBMITTED: "已提交",
  UNDER_REVIEW: "审核中",
  ACCEPTED: "已受理",
  REJECTED: "已驳回",
  LINKED: "已生成工单",
  CANCELLED: "已取消",
  CREATED: "待派工",
  ASSIGNED: "已派工",
  SCHEDULED: "已排期",
  IN_PROGRESS: "维修中",
  WAITING_FOR_PARTS: "等待配件",
  COMPLETED: "待验收",
  PENDING_VERIFICATION: "待验收",
  CLOSED: "已关闭",
};

export function displayChineseText(value?: string | null) {
  if (!value) return "";
  return value
    .replace(/^External Systems$/i, "外部系统")
    .replace(/^Operations Center$/i, "运营中心")
    .replace(/^System Governance$/i, "系统治理")
    .replace(/^Audit Trail$/i, "审计日志")
    .replace(/^Operational Control$/i, "运营控制")
    .replace(/^Service Analytics$/i, "服务统计")
    .replace(/^Maintenance Tasks$/i, "维修任务")
    .replace(/^Maintenance Workspace$/i, "维修工作台")
    .replace(/^Request Review$/i, "报修审核")
    .replace(/^On-site Verification$/i, "现场验收")
    .replace(/^Work Orders$/i, "工单管理")
    .replace(/^New Request$/i, "新建报修")
    .replace(/^My Requests$/i, "我的报修")
    .replace(/^Help Center$/i, "帮助中心")
    .replace(/^Notification Center$/i, "通知中心")
    .replace(/^Mock Adapter$/i, "模拟适配器")
    .replace(/^FULL Sync$/i, "全量同步")
    .replace(/^SUCCEEDED$/i, "已成功")
    .replace(/^HOUSING$/i, "住宿系统")
    .replace(/^STAFF$/i, "人员系统")
    .replace(/^CALENDAR$/i, "排班系统")
    .replace(/^INVENTORY$/i, "库存系统")
    .replace(/^dormitories$/i, "宿舍楼")
    .replace(/^rooms$/i, "房间")
    .replace(/^activeOccupancies$/i, "有效入住")
    .replace(/^workers$/i, "维修人员")
    .replace(/^syncedAvailability$/i, "已同步可用时段")
    .replace(/^parts$/i, "配件")
    .replace(/^stockRows$/i, "库存记录")
    .replace(/^externalMappings$/i, "外部映射")
    .replace(/^AUTH_LOGIN$/i, "用户登录")
    .replace(/^AUTH_REFRESH$/i, "令牌刷新")
    .replace(/^NAVI_INTENT_RESOLVED$/i, "Navi 意图已解析")
    .replace(/^WORK_ORDER_CREATED$/i, "工单已创建")
    .replace(/^REQUEST_ACCEPTED$/i, "报修已受理")
    .replace(/^MAINTENANCE_REQUEST_CREATED$/i, "报修申请已创建")
    .replace(/^VERIFICATION_PASSED$/i, "验收通过")
    .replace(/^VERIFICATION_FAILED$/i, "验收未通过")
    .replace(/^REPAIR_COMPLETED$/i, "维修已完成")
    .replace(/^REPAIR_RESUMED$/i, "维修已恢复")
    .replace(/^REPAIR_PAUSED$/i, "维修已暂停")
    .replace(/^REPAIR_STARTED$/i, "维修已开始")
    .replace(/^AUTH_SESSION$/i, "认证会话")
    .replace(/^WORK_ORDER$/i, "维修工单")
    .replace(/^MAINTENANCE_REQUEST$/i, "报修申请")
    .replace(/^NAVI_INTERACTION$/i, "Navi 交互")
    .replace(/FINAL E2E shared lighting repair \[([^\]]+)\]/gi, "最终验收：共享灯具维修 [$1]")
    .replace(
      /FINAL E2E shared light issue ([ABC]) \[([^\]]+)\]/gi,
      "最终验收：共享灯具问题 $1 [$2]",
    )
    .replace(/FINAL E2E future estimate \[([^\]]+)\]/gi, "最终验收：未来时长估计 [$1]")
    .replace(/Final DormFix end-to-end acceptance test\.?/gi, "最终 DormFix 端到端验收测试。")
    .replace(
      /Repair execution timing and part consumption test\.?/gi,
      "维修执行时间与配件消耗测试。",
    )
    .replace(/Step 12 shared public-area issue ([ABC])/gi, "第 12 步：公共区域共享问题 $1")
    .replace(/Step 12 shared public-area repair/gi, "第 12 步：公共区域共享维修")
    .replace(/Step 6 test: learned estimate snapshot/gi, "第 6 步：动态估计快照测试")
    .replace(/Step 6 test: verified lighting repair/gi, "第 6 步：已验证灯具维修测试")
    .replace(/Step 9 late-schedule operations test/gi, "第 9 步：延迟排期运维测试")
    .replace(/Step 5 test: lighting repair execution/gi, "第 5 步：灯具维修执行测试")
    .replace(/Step 4 test: lighting repair dispatch/gi, "第 4 步：灯具维修派工测试")
    .replace(
      /Final E2E: issue still present; rework required\.?/gi,
      "最终验收：问题仍然存在，需要返工。",
    )
    .replace(/issue still present; rework required\.?/gi, "问题仍然存在，需要返工。")
    .replace(/WorkOrder created and repair plan generated\.?/gi, "工单已创建并生成维修计划。")
    .replace(/Verify learned repair-time snapshot\.?/gi, "验证动态维修时长快照。")
    .replace(/^Assigned to (.+)\.$/i, "已派工给$1。")
    .replace(/^Scheduled for (.+)\.$/i, "计划安排时间：$1。")
    .replace(/Assigned worker started repair work\.?/gi, "维修人员已开始维修。")
    .replace(
      /Assigned worker reported repair work completed; administrator verification is required\.?/gi,
      "维修人员已报告维修完成，等待管理员验收。",
    )
    .replace(/^Paused\.?$/i, "已暂停。")
    .replace(/^WORK_COMPLETED$/i, "维修完成")
    .replace(
      /Initial repair completed for administrator verification\.?/gi,
      "首次维修完成，等待管理员验收。",
    )
    .replace(/Rework completed and retested\.?/gi, "返工完成并重新测试。")
    .replace(/late-schedule operations test/gi, "延迟排期运维测试")
    .replace(/lighting repair execution/gi, "灯具维修执行")
    .replace(/lighting repair dispatch/gi, "灯具维修派工")
    .replace(/^REPAIRED$/i, "已维修")
    .replace(/^COMPLETED$/i, "已完成")
    .replace(/^PAUSED$/i, "已暂停")
    .replace(/^RESUMED$/i, "已恢复")
    .replace(/^WAITING_FOR_PARTS$/i, "等待配件")
    .replace(/\bmin\b/gi, "分钟");
}

export const notificationTypeLabel: Record<string, string> = {
  REQUEST_UPDATE: "报修",
  ASSIGNMENT: "派工",
  SCHEDULE: "排期",
  REPAIR_UPDATE: "维修",
  VERIFICATION: "验收",
  SYSTEM: "系统",
};

export function formatDate(value?: string | null, withTime = true) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(
    "zh-CN",
    withTime
      ? { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }
      : { year: "numeric", month: "2-digit", day: "2-digit" },
  ).format(date);
}

export function locationText(item: {
  room?: MaintenanceRequest["room"];
  publicArea?: MaintenanceRequest["publicArea"];
}) {
  if (item.room)
    return `${item.room.floor.dormitory.name} ${item.room.floor.floorNumber}楼 ${item.room.roomNumber}室`;
  if (item.publicArea)
    return `${item.publicArea.dormitory.name} ${item.publicArea.floor?.floorNumber ? `${item.publicArea.floor.floorNumber}楼 ` : ""}${item.publicArea.name}`;
  return "未指定";
}

export function StatusBadge({ status }: { status: string }) {
  const tone = ["CLOSED", "ACCEPTED"].includes(status)
    ? "green"
    : ["IN_PROGRESS", "SCHEDULED", "ASSIGNED", "LINKED"].includes(status)
      ? "blue"
      : ["REJECTED", "CANCELLED"].includes(status)
        ? "gray"
        : ["EMERGENCY", "HIGH"].includes(status)
          ? "red"
          : "orange";
  return (
    <span className={`status-badge ${tone}`}>
      {statusLabel[status] ?? priorityLabel[status] ?? displayChineseText(status)}
    </span>
  );
}

export function PageTitle({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        {eyebrow && <span className="eyebrow">{displayChineseText(eyebrow)}</span>}
        <h1>{displayChineseText(title)}</h1>
        {description && <p>{displayChineseText(description)}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">◇</div>
      <strong>{title}</strong>
      <p>{body}</p>
      {action}
    </div>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <div className="error-box">
      {error instanceof ApiError
        ? error.code === "WORK_ORDER_NOT_ASSIGNED_TO_WORKER"
          ? "当前账号没有权限查看这条维修工单。"
          : `${error.code ?? "ERROR"}：${error.message}`
        : error instanceof Error
          ? error.message
          : "发生未知错误"}
    </div>
  );
}

export async function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("读取图片失败。"));
    reader.onload = () => {
      const value = typeof reader.result === "string" ? reader.result : "";
      resolve(value.includes(",") ? (value.split(",")[1] ?? "") : value);
    };
    reader.readAsDataURL(file);
  });
}

export async function openAttachment(attachment: AttachmentInfo) {
  const blob = await apiFetchBlob(`/attachments/${attachment.id}`);
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener,noreferrer");
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function highestPriority(items: MaintenanceRequest[]) {
  const order: Record<string, number> = { LOW: 1, MEDIUM: 2, HIGH: 3, EMERGENCY: 4 };
  return (
    [...items].sort((a, b) => (order[b.reportedUrgency] ?? 0) - (order[a.reportedUrgency] ?? 0))[0]
      ?.reportedUrgency ?? "MEDIUM"
  );
}

export function Metric({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: number | string;
  note: string;
  tone: string;
}) {
  return (
    <article className={`metric-card ${tone}`}>
      <div className="metric-icon">
        {tone === "green" ? "✓" : tone === "blue" ? "⚙" : tone === "purple" ? "◷" : "▤"}
      </div>
      <div>
        <strong>{value}</strong>
        <span>{displayChineseText(label)}</span>
        <small>{displayChineseText(note)}</small>
      </div>
    </article>
  );
}
export function RequestRow({ item }: { item: MaintenanceRequest }) {
  const wo = item.workOrderLinks?.[0]?.workOrder;
  return (
    <Link className="record-row" to={`/student/requests/${item.id}`}>
      <div className="record-thumb">{item.category?.name?.slice(0, 1) ?? "修"}</div>
      <div className="record-main">
        <strong>{displayChineseText(item.title)}</strong>
        <p>{displayChineseText(item.description)}</p>
        <small>
          {locationText(item)} · {item.category?.name ?? "维修"}
        </small>
      </div>
      <div className="record-date">{formatDate(item.createdAt)}</div>
      <div>{wo ? <StatusBadge status={wo.status} /> : <StatusBadge status={item.status} />}</div>
      <span className="row-action">查看详情 ›</span>
    </Link>
  );
}

export function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  );
}
