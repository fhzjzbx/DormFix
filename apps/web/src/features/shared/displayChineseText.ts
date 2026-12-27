const systemLabels: Record<string, string> = {
  PART_WITHDRAWN: "撤回配件申请",
  STOCK_OPEN: "库存期初建账",
  InventoryStock: "库存",
  PartRequest: "配件申请",
  PART_REQUESTED: "申请追加配件",
  PART_APPROVED: "批准追加配件",
  PART_REJECTED: "驳回配件申请",
  STOCK_IN: "补货入库",
  STOCK_OUT: "其他出库",
  HIGH: "高",
  MEDIUM: "中",
  CRITICAL: "严重",
  LOW: "低",
  PENDING: "等待同步",
  RUNNING: "同步中",
  PARTIALLY_SUCCEEDED: "部分成功",
  FAILED: "失败",
  SYNC: "同步",
  EVENT: "操作事件",
  OVERDUE_TARGET: "工单超时",
  SCHEDULE_AFTER_TARGET: "排期过晚",
  MISSED_SCHEDULE: "错过预约",
  WAITING_FOR_PARTS_LONG: "配件等待超时",
  VERIFICATION_BACKLOG: "验收积压",
  AUTH_LOGOUT: "用户退出登录",
  AUTH_LOGOUT_ALL: "退出所有设备",
  DISPATCH_RECOMMENDATIONS_GENERATED: "已生成派工推荐",
  OPERATIONAL_ALERT_GENERATED: "已生成运行预警",
  REPAIR_PART_REQUIREMENTS_UPDATED: "已更新配件需求",
  REPAIR_WAITING_FOR_PARTS: "等待配件",
  REQUEST_ATTACHMENT_UPLOADED: "已上传报修附件",
  WORK_ORDER_ASSIGNED_AND_SCHEDULED: "已派工并排期",
  REQUEST_REJECTED: "报修已驳回",
  Attachment: "附件",
  AuthSession: "认证会话",
  MaintenanceRequest: "报修申请",
  NaviInteraction: "导航助手交互",
  User: "用户",
  WorkOrder: "维修工单",
};

const recordLabels = new Map<string, string>([
  ["REQUEST_CANCELLED", "学生撤销报修"],
  ["WORK_ORDER_REASSIGNED", "工单已改派"],
  ["IN_PROGRESS", "维修中"],
  ["Housing administrator accepted the request.", "宿舍管理员已受理报修申请。"],
  ["PASSED", "验收通过"],
  ["Diagnosis complete; paused before replacement.", "已完成故障诊断，更换灯泡前暂停维修。"],
  ["LED bulb replaced and fixture tested successfully.", "已更换 LED 灯泡，灯具测试通过。"],
  ["Electrical connection tightened; fixture retested successfully.", "已紧固接线，灯具复测通过。"],
  ["Initial diagnosis and fixture inspection.", "初步诊断故障并检查灯具。"],
  ["Initial diagnosis and repair.", "初步诊断故障并维修。"],
  ["Initial repair stage paused.", "首次维修已暂停。"],
  ["LED bulb replaced; initial functional test completed.", "已更换 LED 灯泡并完成初步功能测试。"],
  ["Repair resumed.", "已恢复维修。"],
  ["Replacement work resumed.", "已继续更换灯泡。"],
  ["Rework started after administrator verification failure.", "管理员验收未通过，已开始返工。"],
  ["Final E2E diagnosis.", "最终验收：故障诊断。"],
  ["Final E2E rework.", "最终验收：返工。"],
  ["Resume repair.", "恢复维修。"],
  ["Repair work started.", "已开始维修。"],
  ["Repair work resumed.", "已恢复维修。"],
  [
    "Administrator verification failed; additional repair work is required.",
    "管理员验收未通过，需要继续维修。",
  ],
  [
    "Fixture still flickers after the first repair; additional work is required.",
    "首次维修后灯具仍有闪烁，需要继续维修。",
  ],
  ["On-site verification passed; lighting is stable.", "现场验收通过，照明稳定。"],
  ["Non-repair interruption.", "因非维修事项暂停。"],
  ["Short non-repair interruption.", "因非维修事项短暂暂停。"],
  ["Step 4 dispatch test accepted.", "第 4 步：已受理派工测试申请。"],
  ["Step 5 test accepted.", "第 5 步：已受理测试申请。"],
  ["Step 6 verification test accepted.", "第 6 步：已受理验收测试申请。"],
  ["Step 9 test accepted.", "第 9 步：已受理测试申请。"],
  ["Step 12 accepted for shared repair task.", "第 12 步：已受理共享维修任务。"],
  ["Concurrent/stale review regression check.", "并发审核和过期审核回归测试。"],
  ["Final E2E acceptance.", "最终验收：已受理。"],
  ["Final E2E non-repair pause.", "最终验收：因非维修事项暂停。"],
  ["Future-estimate snapshot check.", "检查后续维修时长估算快照。"],
  [
    "Administrator verification and repair-duration learning test.",
    "管理员验收与维修时长学习测试。",
  ],
  [
    "Create a deliberately late schedule to exercise operational exception alerts.",
    "故意安排延迟维修，测试运行异常提醒。",
  ],
  ["Requires electrical skill and may use an LED bulb.", "需要电工作业技能，可能用到 LED 灯泡。"],
  [
    "Schedule after target completion to create an operational exception.",
    "将排期设在目标完成时间之后，触发运行异常。",
  ],
  [
    "The WorkOrder should snapshot the current learned repair duration.",
    "工单应保存当前动态估算的维修时长。",
  ],
  ["Validate active repair time and inventory consumption.", "验证有效维修时长和库存消耗。"],
  [
    "Validate skill, availability, workload, location, and inventory in dispatch recommendation.",
    "验证派工推荐中的技能、可用时间、工作量、地点和库存因素。",
  ],
  [
    "One physical repair task for two independent public-area reports.",
    "两份独立的公共区域报修申请共用一项维修任务。",
  ],
  [
    "Step 12 public-area duplicate and evidence test.",
    "第 12 步：公共区域重复报修和证据上传测试。",
  ],
  [
    "Two independent reports are linked to one actual repair task.",
    "两份独立报修申请已关联到同一项维修任务。",
  ],
  ["Step 4 test: dorm light dispatch", "第 4 步：宿舍灯具派工测试"],
  ["Step 5 test: repair execution", "第 5 步：维修执行测试"],
  ["Step 9 operations notification test", "第 9 步：运行通知测试"],
  ["Replace the bulb if it is damaged.", "如灯泡损坏，请更换。"],
  ["Reserve one LED bulb.", "预留一个 LED 灯泡。"],
  ["Step 4 test assignment.", "第 4 步：测试派工。"],
  ["Step 5 execution assignment.", "第 5 步：维修执行派工。"],
  ["Step 6 verification assignment.", "第 6 步：验收测试派工。"],
  ["Step 9 intentionally late schedule.", "第 9 步：故意延迟排期。"],
  ["Duplicate active assignment regression check.", "重复派工回归测试。"],
  ["Final E2E administrator-confirmed assignment.", "最终验收：管理员已确认派工。"],
  ["Final E2E on-site verification passed.", "最终验收：现场验收通过。"],
  ["Final E2E planned material.", "最终验收：计划用料。"],
  ["Step 12 material plan.", "第 12 步：用料计划。"],
  ["Assigned from DormFix administrator UI.", "管理员已确认派工。"],
]);
export function displayChineseText(value?: string | null) {
  if (!value) return "";
  const record = recordLabels.get(value.trim());
  if (record) return record;
  const prefix = "需要继续维修：";
  const end = value.indexOf(prefix);
  if (end >= 0) {
    const start = end + prefix.length;
    const note = recordLabels.get(value.slice(start).trim());
    if (note) return value.slice(0, start) + note;
  }
  if (Object.hasOwn(systemLabels, value)) return systemLabels[value]!;
  return value
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, (iso) => {
      const date = new Date(iso);
      return Number.isNaN(date.getTime())
        ? iso
        : date.toLocaleString("zh-CN", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          });
    })
    .replace(/^Step 3 测试：/, "第 3 步测试：")
    .replace(
      /^Administrator verified the repair result and closed the WorkOrder[.]$/,
      "管理员已验收通过并关闭工单。",
    )
    .replace(/^Repair work resumed after the waiting period[.]$/, "等待结束，已恢复维修。")
    .replace(/^Student submitted a maintenance request[.]$/, "学生已提交报修申请。")
    .replace(/^Linked to (.+)[.]$/, "已关联工单 $1。")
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
    .replace(/^Paused\.$/i, "已暂停。")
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
