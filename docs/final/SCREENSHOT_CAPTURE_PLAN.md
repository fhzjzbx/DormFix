# DormFix 1.4.0 实际截图拍摄计划

截图用于替换图文报告中的实施证据。每张截图对应一个明确页面和反馈点，保存到：

`D:\DormFix\docs\final\evidence\`

## 系统同步与宿舍基础信息

| 文件名 | 页面 | 截图内容 |
|---|---|---|
| `01-system-admin-dashboard.png` | 系统管理员工作台 | 运行异常、外部映射、审计事件、已关闭工单等概览 |
| `02-external-sync.png` | 外部同步 | Housing、Staff、Calendar、Inventory 四个同步入口 |
| `03-sync-result.png` | 外部同步 | 最近同步任务、已成功状态和本地投影数量 |
| `04-system-analytics.png` | 数据统计 | 工单、报修、关闭数量和动态维修时长学习 |

## 维修计划与执行

| 文件名 | 页面 | 截图内容 |
|---|---|---|
| `05-work-order-plan.png` | 管理员工单详情 | 维修类型、动态预计、维修人员、计划时间和配件准备 |
| `06-parts-plan.png` | 维修配件计划 | 配件选择、数量、库存可用量和保存计划 |
| `07-worker-task-detail.png` | 维修人员工单详情 | 预计维修、实际累计、预约时间和维修记录 |
| `08-repair-pause-or-waiting-parts.png` | 维修执行页面 | 暂停或等待配件状态，以及有效时间说明 |
| `09-failed-verification.png` | 管理员现场验收 | 验收未通过、失败原因和返工状态 |
| `10-rework-closed-work-order.png` | 工单详情 | 返工完成、管理员验收通过和 CLOSED 状态 |
| `11-duration-learning-result.png` | 数据统计或工单详情 | 历史预计、实际有效维修和学习后预计 |

## 派工候选与支持系统

| 文件名 | 页面 | 截图内容 |
|---|---|---|
| `12-dispatch-candidates.png` | 管理员派工建议 | 至少两个候选人及其总分 |
| `13-dispatch-score-reasons.png` | 管理员派工建议 | 技能、可用性、负载、位置、配件分数和中文理由 |
| `14-dispatch-time-window.png` | 管理员派工建议 | 修改预约时间后重新生成候选 |
| `15-assignment-confirmed.png` | 工单详情 | 确认派工后的维修人员和计划时间 |
| `16-worker-assigned-task.png` | 维修人员我的工单 | 已派工任务出现在维修人员任务列表 |

## 截图要求

- 使用 125% 或 133% 浏览器缩放。
- 页面中不要出现密码、`.env` 或无关个人信息。
- 不要点击会改变数据库状态的按钮，除非该步骤明确要求演示状态流转。
- 每张图只承担一个证明目的，保证标题、关键字段和状态同时可见。
- 截图完成后，在 `MANUAL_ACCEPTANCE_RECORD.md` 中记录文件名和页面状态。
