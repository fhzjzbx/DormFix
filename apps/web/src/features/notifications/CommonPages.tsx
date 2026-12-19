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
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const load = () =>
    apiFetch<{ items: NotificationItem[]; unreadCount: number }>("/notifications?limit=50")
      .then((r) => {
        setItems(r.items);
        setUnread(r.unreadCount);
      })
      .catch(reportUiError);
  useEffect(() => {
    void load();
  }, []);
  async function read(item: NotificationItem) {
    try {
      if (!item.readAt) await apiFetch(`/notifications/${item.id}/read`, { method: "PATCH" });
      await load();
    } catch (error) {
      reportUiError(error);
    }
  }
  async function readAll() {
    try {
      await apiFetch("/notifications/read-all", { method: "POST" });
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
        <div className="notification-list">
          {items.map((i) => (
            <Link
              key={i.id}
              className={i.readAt ? "notification-item" : "notification-item unread"}
              to={i.route || "#"}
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
            "系统从初始标准值开始，只用通过管理员验收的历史工单实际有效维修时间进行 EWMA 动态校准。",
          ],
          [
            "为什么维修完成后还没有关闭？",
            "维修人员的 Completed 仅表示报告完成，管理员现场验收通过后才进入 Closed。",
          ],
          [
            "Navi 会自动替我操作吗？",
            "不会。Navi 只识别意图并推荐白名单页面，不具备提交、派工、改状态或验收权限。",
          ],
          [
            "外部系统数据来自哪里？",
            "课程环境使用 Housing、Staff、Calendar、Inventory Mock Adapter；正式部署时可替换为真实校园系统接口。",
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
