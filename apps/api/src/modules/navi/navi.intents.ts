export type NaviRole = "STUDENT" | "HOUSING_ADMIN" | "MAINTENANCE_WORKER" | "SYSTEM_ADMIN";

export interface NaviIntentDefinition {
  code: string;
  label: string;
  description: string;
  allowedRoles: NaviRole[];
  routeByRole: Partial<Record<NaviRole, string>>;
  examples: string[];
  keywords: string[];
}

const allRoles: NaviRole[] = ["STUDENT", "HOUSING_ADMIN", "MAINTENANCE_WORKER", "SYSTEM_ADMIN"];
const housingAdminRoles: NaviRole[] = ["HOUSING_ADMIN"];
const operationalAdminRoles: NaviRole[] = ["HOUSING_ADMIN", "SYSTEM_ADMIN"];

export const NAVI_INTENTS: NaviIntentDefinition[] = [
  {
    code: "OPEN_DASHBOARD",
    label: "打开首页",
    description: "前往当前角色的 DormFix 工作首页。",
    allowedRoles: allRoles,
    routeByRole: {
      STUDENT: "/student/dashboard",
      HOUSING_ADMIN: "/admin/dashboard",
      MAINTENANCE_WORKER: "/worker/dashboard",
      SYSTEM_ADMIN: "/system/dashboard",
    },
    examples: [
      "open my dashboard",
      "take me to the home page",
      "go to dashboard",
      "打开首页",
      "回到主页",
      "进入工作台",
    ],
    keywords: ["dashboard", "home", "主页", "首页", "工作台"],
  },
  {
    code: "CREATE_MAINTENANCE_REQUEST",
    label: "新建报修",
    description: "学生填写并提交新的宿舍维修申请。",
    allowedRoles: ["STUDENT"],
    routeByRole: { STUDENT: "/student/requests/new" },
    examples: [
      "i want to submit a maintenance request",
      "create a new repair request",
      "report a broken light",
      "我要报修",
      "提交新的维修申请",
      "宿舍东西坏了怎么报修",
      "水龙头漏水我要提交报修",
    ],
    keywords: ["submit", "create", "request", "report", "broken", "报修", "提交", "新建", "故障"],
  },
  {
    code: "VIEW_MY_REQUESTS",
    label: "查看我的报修",
    description: "学生查看本人报修列表、处理进度和历史记录。",
    allowedRoles: ["STUDENT"],
    routeByRole: { STUDENT: "/student/requests" },
    examples: [
      "show my repair requests",
      "show my repair progress",
      "where is my maintenance request",
      "view previous repair records",
      "查看我的报修进度",
      "我之前的维修到哪里了",
      "查看以前提交的报修",
      "我的报修记录",
    ],
    keywords: [
      "my",
      "progress",
      "previous",
      "history",
      "requests",
      "我的",
      "进度",
      "记录",
      "以前",
      "之前",
    ],
  },
  {
    code: "REVIEW_REQUESTS",
    label: "审核报修申请",
    description: "管理员查看并审核待处理的学生报修申请。",
    allowedRoles: housingAdminRoles,
    routeByRole: { HOUSING_ADMIN: "/admin/requests" },
    examples: [
      "show pending requests for review",
      "review maintenance requests",
      "open the request review queue",
      "查看待审核报修",
      "审核学生报修申请",
      "打开待受理申请",
    ],
    keywords: ["review", "pending", "approve", "requests", "审核", "待审核", "受理", "申请"],
  },
  {
    code: "MANAGE_WORK_ORDERS",
    label: "管理维修工单",
    description: "管理员查看维修工单、派工和排期。",
    allowedRoles: housingAdminRoles,
    routeByRole: { HOUSING_ADMIN: "/admin/work-orders" },
    examples: [
      "manage work orders",
      "assign a worker to a work order",
      "open dispatch and scheduling",
      "查看维修工单",
      "我要给工单派维修人员",
      "打开派工和排期",
    ],
    keywords: ["work order", "dispatch", "assign", "schedule", "工单", "派工", "分配", "排期"],
  },
  {
    code: "VERIFY_REPAIR",
    label: "管理员现场验收",
    description: "管理员查看待验收工单并记录现场核验结果。",
    allowedRoles: housingAdminRoles,
    routeByRole: { HOUSING_ADMIN: "/admin/verification" },
    examples: [
      "show repairs waiting for verification",
      "verify a completed repair",
      "open on-site verification",
      "查看待验收维修",
      "管理员现场验收",
      "确认维修结果",
    ],
    keywords: ["verification", "verify", "completed", "验收", "核验", "维修结果", "待验收"],
  },
  {
    code: "VIEW_OPERATIONAL_ALERTS",
    label: "查看异常与超时任务",
    description: "管理员查看超时、错过预约、等待配件和验收积压。",
    allowedRoles: operationalAdminRoles,
    routeByRole: { HOUSING_ADMIN: "/admin/operations", SYSTEM_ADMIN: "/system/operations" },
    examples: [
      "show overdue work orders",
      "show operational exceptions",
      "which jobs are late",
      "查看超时工单",
      "有哪些异常维修任务",
      "查看等待配件太久的工单",
    ],
    keywords: ["overdue", "late", "exception", "alert", "超时", "异常", "告警", "等待配件"],
  },
  {
    code: "MANAGE_INVENTORY",
    label: "库存管理",
    description: "管理配件入库、补货、追加审批和消耗统计。",
    allowedRoles: operationalAdminRoles,
    routeByRole: { HOUSING_ADMIN: "/admin/inventory", SYSTEM_ADMIN: "/system/inventory" },
    examples: ["库存管理", "审批追加配件", "查看库存", "配件补货", "消耗统计"],
    keywords: ["配件库存", "库存管理", "入库", "出库", "补货", "配件审批", "消耗统计"],
  },
  {
    code: "MANAGE_INTEGRATIONS",
    label: "外部系统同步",
    description: "管理员查看 Housing、Staff、Calendar 和 Inventory 同步状态。",
    allowedRoles: ["SYSTEM_ADMIN"],
    routeByRole: { SYSTEM_ADMIN: "/system/integrations" },
    examples: [
      "show integration sync status",
      "sync housing data",
      "check calendar integration",
      "查看外部系统同步",
      "同步学生入住信息",
      "查看库存同步状态",
    ],
    keywords: [
      "integration",
      "sync",
      "housing",
      "calendar",
      "inventory",
      "同步",
      "外部系统",
      "入住",
      "库存",
    ],
  },
  {
    code: "VIEW_AUDIT_LOGS",
    label: "查看审计日志",
    description: "管理员查询关键业务操作和系统事件的审计记录。",
    allowedRoles: ["SYSTEM_ADMIN"],
    routeByRole: { SYSTEM_ADMIN: "/system/audit" },
    examples: [
      "show audit logs",
      "who changed this work order",
      "view system audit history",
      "查看审计日志",
      "谁修改了这个工单",
      "查看操作历史",
    ],
    keywords: ["audit", "logs", "history", "changed", "审计", "日志", "操作历史", "谁修改"],
  },
  {
    code: "VIEW_WORKER_TASKS",
    label: "查看我的维修任务",
    description: "维修人员查看当前已分配的维修任务。",
    allowedRoles: ["MAINTENANCE_WORKER"],
    routeByRole: { MAINTENANCE_WORKER: "/worker/tasks" },
    examples: [
      "show my repair tasks",
      "what jobs are assigned to me",
      "open my work orders",
      "查看我的维修任务",
      "今天有哪些工单分给我",
      "我的维修工单",
    ],
    keywords: ["my", "tasks", "assigned", "jobs", "我的", "维修任务", "分给我", "工单"],
  },
  {
    code: "VIEW_WORKER_SCHEDULE",
    label: "查看维修日程",
    description: "维修人员查看自己的工作排期和可用时间。",
    allowedRoles: ["MAINTENANCE_WORKER"],
    routeByRole: { MAINTENANCE_WORKER: "/worker/schedule" },
    examples: [
      "show my schedule",
      "when is my next repair",
      "open my calendar",
      "查看我的维修日程",
      "下一次维修是什么时候",
      "我的排班",
    ],
    keywords: ["schedule", "calendar", "next", "when", "日程", "排班", "什么时候", "时间"],
  },
  {
    code: "VIEW_WORKER_HISTORY",
    label: "查看维修历史",
    description: "维修人员查看已经处理过的维修任务与记录。",
    allowedRoles: ["MAINTENANCE_WORKER"],
    routeByRole: { MAINTENANCE_WORKER: "/worker/history" },
    examples: [
      "show my completed repair history",
      "view previous repair jobs",
      "open maintenance history",
      "查看维修历史",
      "我之前修过哪些工单",
      "已完成的维修记录",
    ],
    keywords: ["completed", "history", "previous", "维修历史", "以前", "已完成", "记录"],
  },
  {
    code: "VIEW_NOTIFICATIONS",
    label: "查看通知",
    description: "查看当前账号的 DormFix 通知中心。",
    allowedRoles: allRoles,
    routeByRole: {
      STUDENT: "/student/notifications",
      HOUSING_ADMIN: "/admin/notifications",
      MAINTENANCE_WORKER: "/worker/notifications",
      SYSTEM_ADMIN: "/system/notifications",
    },
    examples: [
      "show my notifications",
      "do i have new alerts",
      "open notification center",
      "查看通知",
      "有没有新的消息",
      "打开通知中心",
    ],
    keywords: ["notifications", "alerts", "messages", "通知", "消息", "提醒"],
  },
  {
    code: "OPEN_HELP",
    label: "打开帮助",
    description: "查看 DormFix 使用帮助和常见问题。",
    allowedRoles: allRoles,
    routeByRole: {
      STUDENT: "/help",
      HOUSING_ADMIN: "/help",
      MAINTENANCE_WORKER: "/help",
      SYSTEM_ADMIN: "/help",
    },
    examples: [
      "open help",
      "how do i use dormfix",
      "show frequently asked questions",
      "打开帮助",
      "怎么使用系统",
      "查看常见问题",
    ],
    keywords: ["help", "faq", "how", "帮助", "怎么", "常见问题", "使用"],
  },
];

export function naviIntentByCode(code: string) {
  return NAVI_INTENTS.find((intent) => intent.code === code);
}

export function routeForRole(intent: NaviIntentDefinition, role: NaviRole) {
  return intent.routeByRole[role] ?? null;
}

export function intentsForRole(role: NaviRole) {
  return NAVI_INTENTS.filter((intent) => intent.allowedRoles.includes(role));
}
