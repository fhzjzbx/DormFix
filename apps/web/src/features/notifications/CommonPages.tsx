import { useAuth } from "../../app/auth";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch, reportUiError } from "../../app/api";
import type { NotificationItem } from "../../app/types";
import {
  EmptyState,
  PageTitle,
  displayChineseText,
  formatDate,
  notificationTypeLabel,
} from "../shared/page-ui";

export function NotificationsPage() {
  const { user } = useAuth();
  const [page, setPage] = useState(1),
    [pages, setPages] = useState(1),
    [unreadOnly, setOnly] = useState(false),
    [kind, setKind] = useState("");
  function target(route?: string | null) {
    if (route?.startsWith("/admin/work-orders/")) {
      if (user?.role === "SYSTEM_ADMIN") return "/system/operations";
      if (user?.role === "MAINTENANCE_WORKER")
        return route.replace("/admin/work-orders/", "/worker/tasks/");
    }
    return route || "#";
  }
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const load = () =>
    apiFetch<{ items: NotificationItem[]; unreadCount: number; totalPages: number }>(
      `/notifications?limit=20&page=${page}&unreadOnly=${unreadOnly}${kind ? "&type=" + kind : ""}`,
    )
      .then((r) => {
        setItems(r.items);
        setPages(r.totalPages);
        if (page > r.totalPages) setPage(r.totalPages);
        setUnread(r.unreadCount);
      })
      .catch(reportUiError);
  useEffect(() => {
    void load();
  }, [page, unreadOnly, kind]);
  async function read(item: NotificationItem) {
    try {
      if (!item.readAt) await apiFetch(`/notifications/${item.id}/read`, { method: "PATCH" });
      window.dispatchEvent(new Event("dormfix-read"));
      await load();
    } catch (error) {
      reportUiError(error);
    }
  }
  async function readAll() {
    try {
      await apiFetch("/notifications/read-all", { method: "POST" });
      window.dispatchEvent(new Event("dormfix-read"));
      await load();
    } catch (error) {
      reportUiError(error);
    }
  }
  return (
    <>
      <PageTitle
        eyebrow="通知中心"
        title="通知中心"
        description={`当前有 ${unread} 条未读消息。`}
        actions={
          <button className="secondary-button" onClick={() => void readAll()}>
            全部标为已读
          </button>
        }
      />
      <section className="panel">
        <div className="execution-actions">
          <select
            aria-label="通知类型"
            value={kind}
            onChange={(e) => {
              setPage(1);
              setKind(e.target.value);
            }}
          >
            <option value="">全部通知</option>
            {Object.entries(notificationTypeLabel).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button
            className="secondary-button"
            onClick={() => {
              setPage(1);
              setOnly(!unreadOnly);
            }}
          >
            {unreadOnly ? "显示全部" : "只看未读"}
          </button>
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
        </div>
        <div className="notification-list">
          {items.map((i) => (
            <Link
              key={i.id}
              className={i.readAt ? "notification-item" : "notification-item unread"}
              to={target(i.route)}
              onClick={() => void read(i)}
            >
              <span className="notification-type">{notificationTypeLabel[i.type] ?? "消息"}</span>
              <div>
                <strong>{displayChineseText(i.title)}</strong>
                <p>{displayChineseText(i.body)}</p>
                <small>{formatDate(i.createdAt)}</small>
              </div>
              {!i.readAt && <b />}
            </Link>
          ))}
        </div>
        {!items.length && (
          <EmptyState title="暂无通知" body="新的报修、派工、维修和验收消息会显示在这里。" />
        )}
      </section>
    </>
  );
}

export function HelpPage() {
  return (
    <>
      <PageTitle
        eyebrow="帮助中心"
        title="常见问题"
        description="DormFix 当前课程原型的主要使用规则。"
      />
      <div className="faq-grid">
        {[
          [
            "学生如何报修？",
            "进入“我要报修”，选择当前位置、维修类别、具体问题和方便上门的时间，然后提交。",
          ],
          ["谁决定维修优先级？", "学生只提交主观紧急程度；正式优先级与派工由管理员确认。"],
          [
            "预计维修时间如何得出？",
            "系统从初始标准值开始，只用通过管理员验收的历史工单实际有效维修时间通过指数加权移动平均法动态校准。",
          ],
          [
            "为什么维修完成后还没有关闭？",
            "维修人员报告完成后，工单进入待验收状态。管理员现场验收通过后，工单才会关闭。",
          ],
          [
            "Navi 会自动替我操作吗？",
            "不会。Navi 只识别意图并推荐白名单页面，不具备提交、派工、改状态或验收权限。",
          ],
          [
            "外部系统数据来自哪里？",
            "课程环境使用 住宿、人员、排班和库存系统的模拟接口；正式部署时可替换为真实校园系统接口。",
          ],
        ].map(([q, a]) => (
          <article className="faq-card" key={q}>
            <strong>{q}</strong>
            <p>{a}</p>
          </article>
        ))}
      </div>
    </>
  );
}
