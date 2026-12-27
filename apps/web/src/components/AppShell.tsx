import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, matchPath, useLocation, useNavigate } from "react-router-dom";
import { apiFetch, reportUiError } from "../app/api";
import { useAuth } from "../app/auth";
import type { UserRole } from "../app/types";
import { NaviAssistant } from "./NaviAssistant";

type IconName =
  | "home"
  | "plus"
  | "list"
  | "bell"
  | "tool"
  | "shield"
  | "sync"
  | "alert"
  | "history"
  | "help"
  | "chart";

function Icon({ name }: { name: IconName }) {
  const common = {
    width: 19,
    height: 19,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  const paths: Record<IconName, ReactNode> = {
    home: (
      <>
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V21h14V9.5" />
        <path d="M9 21v-6h6v6" />
      </>
    ),
    plus: (
      <>
        <path d="M12 5v14M5 12h14" />
        <circle cx="12" cy="12" r="9" />
      </>
    ),
    list: (
      <>
        <path d="M9 6h11M9 12h11M9 18h11" />
        <path d="M4 6h.01M4 12h.01M4 18h.01" />
      </>
    ),
    bell: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
        <path d="M10 21h4" />
      </>
    ),
    tool: (
      <>
        <path d="M14.7 6.3a4 4 0 0 0-5-5l2.2 2.2-2.8 2.8L6.9 4.1a4 4 0 0 0 5 5L20 17.2a2 2 0 0 1-2.8 2.8L9.1 11.9" />
      </>
    ),
    shield: (
      <>
        <path d="M12 3 4 6v5c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10V6l-8-3Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    sync: (
      <>
        <path d="M20 7h-6V1" />
        <path d="M20 7a8 8 0 1 0 1.2 8" />
      </>
    ),
    alert: (
      <>
        <path d="M10.3 3.8 2.3 18a2 2 0 0 0 1.7 3h16a2 2 0 0 0 1.7-3l-8-14.2a2 2 0 0 0-3.4 0Z" />
        <path d="M12 9v4M12 17h.01" />
      </>
    ),
    history: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7" />
        <path d="M3 3v6h6M12 7v5l3 2" />
      </>
    ),
    help: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M9.8 9a2.3 2.3 0 1 1 3.4 2c-.8.4-1.2.9-1.2 2M12 17h.01" />
      </>
    ),
    chart: (
      <>
        <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
      </>
    ),
  };
  return <svg {...common}>{paths[name]}</svg>;
}

type NavItem = { to: string; label: string; icon: IconName };

function navForRole(role: UserRole): NavItem[] {
  if (role === "STUDENT")
    return [
      { to: "/student/dashboard", label: "首页", icon: "home" },
      { to: "/student/requests/new", label: "我要报修", icon: "plus" },
      { to: "/student/requests", label: "我的报修", icon: "list" },
      { to: "/student/notifications", label: "通知中心", icon: "bell" },
      { to: "/help", label: "常见问题", icon: "help" },
    ];
  if (role === "MAINTENANCE_WORKER")
    return [
      { to: "/worker/dashboard", label: "维修工作台", icon: "home" },
      { to: "/worker/tasks", label: "我的工单", icon: "tool" },
      { to: "/worker/schedule", label: "日程安排", icon: "list" },
      { to: "/worker/history", label: "维修记录", icon: "history" },
      { to: "/worker/notifications", label: "通知中心", icon: "bell" },
    ];
  if (role === "SYSTEM_ADMIN")
    return [
      { to: "/system/dashboard", label: "系统工作台", icon: "home" },
      { to: "/system/operations", label: "运行异常", icon: "alert" },
      { to: "/system/integrations", label: "外部同步", icon: "sync" },
      { to: "/system/inventory", label: "库存管理", icon: "list" },
      { to: "/system/analytics", label: "运行统计", icon: "chart" },
      { to: "/system/audit", label: "审计日志", icon: "history" },
      { to: "/system/notifications", label: "通知中心", icon: "bell" },
    ];
  return [
    { to: "/admin/dashboard", label: "管理员工作台", icon: "home" },
    { to: "/admin/requests", label: "报修审核", icon: "list" },
    { to: "/admin/work-orders", label: "工单管理", icon: "tool" },
    { to: "/admin/verification", label: "现场验收", icon: "shield" },
    { to: "/admin/operations", label: "异常任务", icon: "alert" },
    { to: "/admin/inventory", label: "库存管理", icon: "list" },
    { to: "/admin/analytics", label: "数据统计", icon: "chart" },
    { to: "/admin/notifications", label: "通知中心", icon: "bell" },
  ];
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [low, setLow] = useState(0);
  useEffect(() => {
    if (user?.role !== "HOUSING_ADMIN" && user?.role !== "SYSTEM_ADMIN") return;
    let active = true;
    const check = () => {
      void apiFetch<{ low: number }>("/inventory/alerts")
        .then((r) => {
          if (active) setLow(r.low);
        })
        .catch(reportUiError);
    };
    check();
    window.addEventListener("dormfix-stock", check);
    return () => {
      active = false;
      window.removeEventListener("dormfix-stock", check);
    };
  }, [user?.role, location.pathname]);
  const [unread, setUnread] = useState(0);
  const [search, setSearch] = useState("");
  const [uiError, setUiError] = useState<string | null>(null);
  const items = useMemo(() => (user ? navForRole(user.role) : []), [user]);
  const activeItem = items
    .filter((item) => matchPath({ path: item.to, end: false }, location.pathname))
    .sort((a, b) => b.to.length - a.to.length)[0];

  useEffect(() => {
    let active = true;
    const read = () =>
      void apiFetch<{ unreadCount: number }>("/notifications/unread-count")
        .then((data) => active && setUnread(data.unreadCount))
        .catch(reportUiError);
    read();
    window.addEventListener("dormfix-read", read);
    return () => {
      active = false;
      window.removeEventListener("dormfix-read", read);
    };
  }, [location.pathname]);

  useEffect(() => {
    const showError = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      setUiError(detail || "请求失败，请稍后重试。");
    };
    window.addEventListener("dormfix-ui-error", showError);
    return () => window.removeEventListener("dormfix-ui-error", showError);
  }, []);

  if (!user) return <>{children}</>;

  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    const question = search.trim();
    if (!question) return;
    window.dispatchEvent(new CustomEvent("dormfix-navi-question", { detail: question }));
    setSearch("");
  };

  return (
    <div className="app-frame">
      <aside className="sidebar">
        <button
          className="brand"
          onClick={() =>
            navigate(
              user.role === "STUDENT"
                ? "/student/dashboard"
                : user.role === "MAINTENANCE_WORKER"
                  ? "/worker/dashboard"
                  : user.role === "SYSTEM_ADMIN"
                    ? "/system/dashboard"
                    : "/admin/dashboard",
            )
          }
        >
          <span className="brand-mark">D</span>
          <span>
            <strong>DormFix</strong>
            <small>宿舍报修服务平台</small>
          </span>
        </button>
        <nav className="side-nav">
          {items.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              aria-current={item === activeItem ? "page" : undefined}
              className={item === activeItem ? "side-link active" : "side-link"}
            >
              <span className="side-icon">
                <Icon name={item.icon} />
              </span>
              <span>{item.label}</span>
              {item.label === "库存管理" && low > 0 && (
                <b className="nav-count" title={low + " 项库存需补货"}>
                  {low}
                </b>
              )}
              {item.label === "通知中心" && unread > 0 && (
                <b className="nav-count">{unread > 99 ? "99+" : unread}</b>
              )}
            </Link>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="mini-user">
            <span>{user.displayName.slice(0, 1)}</span>
            <div>
              <strong>{user.displayName}</strong>
              <small title={user.email}>{user.email}</small>
            </div>
          </div>
          <button
            className="text-button"
            onClick={async () => {
              await logout();
              navigate("/login", { replace: true });
            }}
          >
            退出登录
          </button>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <form className="top-search" onSubmit={onSearch}>
            <Icon name="help" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="搜索功能或直接问 Navi，例如：我想查看报修进度"
            />
          </form>
          <div className="top-actions">
            <button
              className="icon-button"
              onClick={() =>
                navigate(
                  user.role === "STUDENT"
                    ? "/student/notifications"
                    : user.role === "MAINTENANCE_WORKER"
                      ? "/worker/notifications"
                      : user.role === "SYSTEM_ADMIN"
                        ? "/system/notifications"
                        : "/admin/notifications",
                )
              }
            >
              <Icon name="bell" />
              {unread > 0 && <span className="notification-dot" />}
            </button>
            <div className="top-user">
              <span className="avatar">{user.displayName.slice(0, 1)}</span>
              <div>
                <strong>{user.displayName}</strong>
                <small>
                  {user.role === "STUDENT"
                    ? "住宿学生"
                    : user.role === "MAINTENANCE_WORKER"
                      ? "维修人员"
                      : user.role === "SYSTEM_ADMIN"
                        ? "系统管理员"
                        : "后勤管理员"}
                </small>
              </div>
            </div>
          </div>
        </header>
        <main className="main-content">
          {uiError && (
            <div className="error-box" role="alert">
              <span>{uiError}</span>
              <button type="button" className="text-button" onClick={() => setUiError(null)}>
                关闭
              </button>
            </div>
          )}
          {children}
        </main>
      </div>
      <NaviAssistant />
    </div>
  );
}
