# 教师反馈到 DormFix 1.4.0 的追踪矩阵

## 反馈 0：宿舍基本信息初始化与入住信息同步

### 已实现内容

DormFix 使用 `Dormitory`、`Floor`、`Room`、`PublicArea` 和 `Occupancy` 保存宿舍结构与学生有效入住关系。Housing、Staff、Calendar 和 Inventory 通过 Mock Adapter 进入集成模块，`ExternalEntityMapping`、`SyncJob` 和 `SyncLog` 保存外部实体映射、同步任务和同步结果。系统管理员可以在“外部同步”页面查看四类同步入口、最近同步任务和本地投影统计。学生访问私人房间申请时，业务层检查当前有效 `Occupancy`，住宿关系失效后不能继续读取原房间私人报修。

### 实验与结果

最终 E2E 第 2 步刷新外部主数据，并在 Run ID `1AE65961` 中记录 18 个集成映射。系统管理员同步页面可以显示住宿、人员、排班和库存四类来源，以及宿舍、房间、有效入住、维修人员、可用时段、配件和库存记录数量。

### 当前边界

当前使用 Mock Adapter，尚未连接学校真实住宿系统、学生入住系统或统一身份系统。生产化阶段还需要补充真实接口、定时调度、失败重试、字段冲突处理和同步权限审计。

### 建议演示证据

- `01-system-admin-dashboard.png`
- `02-external-sync.png`
- `03-sync-result.png`
- `04-system-analytics.png`

## 反馈 1：维修依赖人员、零部件、配件与时间要求

### 已实现内容

维修类型通过 `RepairTypeSkill` 定义所需技能，维修人员通过 `WorkerSkill` 保存认证技能和熟练度，`WorkerAvailability` 保存可用时间段。工单创建时复制技能要求和预计时长快照。维修计划保存配件需求、配件准备状态和预约时间。`Part`、`InventoryStock`、`PartReservation` 和 `PartConsumption` 分别表示配件目录、库存、预留和实际消耗。维修执行支持开始、暂停、等待配件、恢复和报告完成，暂停及等待配件时间不计入有效维修时长。通过验收的工单才会更新 `RepairTimeProfile`，动态估时采用冷启动保护和 EWMA。

### 实验与结果

最新最终 E2E 记录历史预计 38 分钟、实际有效维修 60 分钟、学习后预计 41 分钟和未来工单快照 41 分钟。失败验收会返回维修流程，返工记录继续保留，最终通过验收后工单进入 `CLOSED`。

### 当前边界

人员、排班和库存仍由 Mock Adapter 提供。维修人员改派、学生取消报修、复杂采购流程和缺件后的真实再次上门政策尚未实现。

### 建议演示证据

- `05-work-order-plan.png`
- `06-parts-plan.png`
- `07-worker-task-detail.png`
- `08-repair-pause-or-waiting-parts.png`
- `09-failed-verification.png`
- `10-rework-closed-work-order.png`
- `11-duration-learning-result.png`

## 反馈 2：派工依赖外部系统和支持功能

### 已实现内容

派工推荐综合技能匹配、可用时间、当前负载、地点和配件准备五项因素。权重分别为 40%、25%、20%、10% 和 5%。缺少必需技能、预约时间不可用或必需配件未准备好时，候选人不能正式派工。管理员生成推荐后仍需确认维修人员，确认服务会再次检查硬性条件。工单 `version` 用于并发比较，数据库部分唯一索引保证一张工单最多存在一条 ACTIVE 派工。前端显示候选分数和中文理由，便于说明高分和低分原因。

### 实验与结果

派工页面可以显示王师傅、李师傅和不满足条件的候选人，并分别列出技能、可用性、负载、位置和配件分数。最终 E2E 第 8 步验证推荐和管理员确认，第 17 步验证权限边界。

### 当前边界

真实 Staff、Calendar 和 Inventory 系统尚未接入。维修人员改派、生产级任务调度、分布式锁和集中监控仍属于后续生产化工作。

### 建议演示证据

- `12-dispatch-candidates.png`
- `13-dispatch-score-reasons.png`
- `14-dispatch-time-window.png`
- `15-assignment-confirmed.png`
- `16-worker-assigned-task.png`
