# DormFix 数据字典

## 1. 说明

DormFix 使用 PostgreSQL 和 Prisma。当前 `prisma/schema.prisma` 定义 40 个模型和 17 个枚举。本数据字典按业务领域说明各模型的用途、关键字段、约束和主要关系。

字段定义及唯一约束以 Prisma Schema 为准。部分跨字段规则由服务层执行，例如报修位置必须在房间和公共区域之间二选一，这类规则不一定表现为数据库 CHECK 约束。

## 2. 通用字段与类型

| 写法                          | 含义                          |
| ----------------------------- | ----------------------------- |
| `String @id @default(uuid())` | UUID 字符串主键               |
| `DateTime @default(now())`    | 创建时由数据库写入当前时间    |
| `DateTime @updatedAt`         | 更新记录时由 Prisma 自动刷新  |
| `String?`、`DateTime?`        | 可为空字段                    |
| `Json?`                       | 可为空的 PostgreSQL JSON 数据 |
| `@unique`                     | 单字段唯一约束                |
| `@@unique([...])`             | 复合唯一约束                  |
| `@@index([...])`              | 查询索引，不代表唯一          |

大多数业务实体使用 `createdAt` 记录创建时间，主数据和可变实体通常同时使用 `updatedAt`。日期时间字段按 UTC 保存，展示时由应用处理时区。

## 3. 枚举

### 3.1 用户与同步

| 枚举                 | 值                                                                                 | 用途                                                   |
| -------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `UserRole`           | `STUDENT`、`HOUSING_ADMIN`、`MAINTENANCE_WORKER`、`SYSTEM_ADMIN`                   | 用户角色：宿舍管理员处理业务，系统管理员负责运营与审计 |
| `AccountStatus`      | `ACTIVE`、`INACTIVE`、`SUSPENDED`                                                  | 账号状态                                               |
| `ExternalSystem`     | `HOUSING`、`STAFF`、`INVENTORY`、`CALENDAR`                                        | 外部系统类型                                           |
| `ExternalEntityType` | `USER`、`DORMITORY`、`FLOOR`、`ROOM`、`PUBLIC_AREA`、`OCCUPANCY`、`WORKER`、`PART` | 外部映射的实体类型                                     |
| `SyncType`           | `FULL`、`INCREMENTAL`                                                              | 全量或增量同步                                         |
| `SyncStatus`         | `PENDING`、`RUNNING`、`SUCCEEDED`、`PARTIALLY_SUCCEEDED`、`FAILED`                 | 同步任务状态                                           |
| `SyncAction`         | `CREATED`、`UPDATED`、`SKIPPED`、`CONFLICT`、`FAILED`                              | 单条同步处理结果                                       |

### 3.2 报修、工单与资源

| 枚举                       | 值                                                                                                                                 | 用途               |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `MaintenanceRequestStatus` | `SUBMITTED`、`UNDER_REVIEW`、`ACCEPTED`、`REJECTED`、`LINKED`、`CANCELLED`                                                         | 学生报修状态       |
| `Priority`                 | `LOW`、`MEDIUM`、`HIGH`、`EMERGENCY`                                                                                               | 申请与工单优先级   |
| `WorkOrderStatus`          | `CREATED`、`ASSIGNED`、`SCHEDULED`、`IN_PROGRESS`、`WAITING_FOR_PARTS`、`COMPLETED`、`PENDING_VERIFICATION`、`CLOSED`、`CANCELLED` | 工单生命周期       |
| `AssignmentStatus`         | `ACTIVE`、`REASSIGNED`、`CANCELLED`、`COMPLETED`                                                                                   | 派工记录状态       |
| `AvailabilityStatus`       | `AVAILABLE`、`UNAVAILABLE`、`LEAVE`                                                                                                | 维修人员时间段状态 |
| `ReservationStatus`        | `RESERVED`、`RELEASED`、`CONSUMED`、`CANCELLED`                                                                                    | 配件预留状态       |
| `RepairRecordResult`       | `IN_PROGRESS`、`WORK_COMPLETED`、`PAUSED`、`WAITING_FOR_PARTS`、`FAILED`                                                           | 单次维修会话结果   |
| `VerificationResult`       | `PASSED`、`FAILED`                                                                                                                 | 管理员验收结果     |

### 3.3 附件与通知

| 枚举               | 值                                                                                    | 用途         |
| ------------------ | ------------------------------------------------------------------------------------- | ------------ |
| `AttachmentKind`   | `REQUEST_EVIDENCE`、`REPAIR_BEFORE`、`REPAIR_AFTER`、`VERIFICATION`、`OTHER`          | 附件业务分类 |
| `NotificationType` | `REQUEST_UPDATE`、`ASSIGNMENT`、`SCHEDULE`、`REPAIR_UPDATE`、`VERIFICATION`、`SYSTEM` | 站内通知分类 |

部分枚举值已经预留但当前流程没有写入路径，包括 `UNDER_REVIEW`、`PENDING_VERIFICATION`、`AssignmentStatus.REASSIGNED`、`AssignmentStatus.CANCELLED`，以及 `REQUEST_EVIDENCE` 之外的附件类型。`MaintenanceRequestStatus.CANCELLED` 也没有当前接口入口。

## 4. 用户、宿舍与外部同步

### 4.1 `User`

系统用户和身份主表。

| 关键字段        | 类型          | 说明                            |
| --------------- | ------------- | ------------------------------- |
| `email`         | String        | 登录邮箱，唯一                  |
| `passwordHash`  | String        | scrypt 密码散列，不保存明文密码 |
| `displayName`   | String        | 显示名称                        |
| `role`          | UserRole      | 用户角色                        |
| `status`        | AccountStatus | 账号状态，默认 `ACTIVE`         |
| `studentNumber` | String?       | 学号，可空且唯一                |
| `phone`         | String?       | 联系电话                        |

主要关联包括住宿关系、学生申请、管理员审核、工单创建、派工、验收、通知、审计、外部映射、维修人员档案和认证会话。

### 4.2 `AuthSession`

数据库认证会话。

| 关键字段                 | 类型      | 说明                                     |
| ------------------------ | --------- | ---------------------------------------- |
| `userId`                 | String    | 所属用户                                 |
| `accessTokenHash`        | String    | 访问令牌 SHA-256 摘要，唯一              |
| `refreshTokenHash`       | String    | 刷新令牌 SHA-256 摘要，唯一              |
| `accessExpiresAt`        | DateTime  | 访问令牌到期时间                         |
| `refreshExpiresAt`       | DateTime  | 刷新令牌到期时间                         |
| `revokedAt`              | DateTime? | 撤销时间                                 |
| `lastUsedAt`             | DateTime? | 最近使用时间，鉴权请求按配置间隔节流写入 |
| `userAgent`、`ipAddress` | String?   | 会话来源信息                             |

删除用户时级联删除会话。

### 4.3 `Dormitory`

宿舍楼主数据。`code` 唯一，包含名称、地址和启用状态。关联楼层、公共区域、库存地点和维修人员常驻宿舍。

### 4.4 `Floor`

宿舍楼层。`dormitoryId` 与 `floorNumber` 组成唯一键。删除宿舍时级联删除楼层。

### 4.5 `Room`

宿舍房间。`floorId` 与 `roomNumber` 组成唯一键。`capacity` 默认 4，`active` 表示是否启用。关联住宿关系、报修申请和工单。

### 4.6 `PublicArea`

宿舍公共区域。`code` 全局唯一，`floorId` 可以为空，因此可表示整栋楼范围的区域。关联报修申请和工单。

### 4.7 `Occupancy`

学生住宿关系。

| 关键字段    | 类型    | 说明               |
| ----------- | ------- | ------------------ |
| `studentId` | String  | 学生用户           |
| `roomId`    | String  | 当前或历史房间     |
| `startDate` | Date    | 入住日期           |
| `endDate`   | Date?   | 结束日期           |
| `active`    | Boolean | 是否为有效住宿关系 |

`studentId`、`roomId` 和 `startDate` 组成唯一键。该表参与私人房间的数据授权判断。

### 4.8 `ExternalEntityMapping`

外部系统实体与 DormFix 内部实体的映射。`externalSystem`、`entityType` 和 `externalKey` 组成唯一键。`internalId` 保存本地实体 ID，`metadata` 保存辅助信息。

### 4.9 `SyncJob`

一次外部同步任务。记录外部系统、同步类型、状态、开始与结束时间、处理数量、成功数量、失败数量和汇总信息。

### 4.10 `SyncLog`

同步任务中的单实体处理日志。记录实体类型、外部键、处理动作、消息和原始或结果载荷。删除同步任务时级联删除日志。

## 5. 报修与工单

### 5.1 `MaintenanceRequest`

学生提交的独立报修申请。

| 关键字段                             | 类型                     | 说明                   |
| ------------------------------------ | ------------------------ | ---------------------- |
| `requestNo`                          | String                   | 业务编号，唯一         |
| `requesterId`                        | String                   | 提交学生               |
| `roomId`                             | String?                  | 私人房间位置           |
| `publicAreaId`                       | String?                  | 公共区域位置           |
| `categoryId`                         | String                   | 维修类别               |
| `repairTypeId`                       | String?                  | 审核前可为空的维修类型 |
| `title`、`description`               | String                   | 申请标题与描述         |
| `reportedUrgency`                    | Priority                 | 学生报告的紧急程度     |
| `status`                             | MaintenanceRequestStatus | 当前状态               |
| `preferredStartAt`、`preferredEndAt` | DateTime?                | 学生期望时间           |
| `reviewerId`、`reviewedAt`           | 可空                     | 审核人和审核时间       |
| `rejectionReason`                    | String?                  | 拒绝原因               |

服务层要求 `roomId` 与 `publicAreaId` 只能填写一个。申请与工单通过 `RequestWorkOrder` 关联，原始申请不会因合并工单而丢失。

### 5.2 `RequestStatusHistory`

报修状态变化记录。保存原状态、目标状态、操作人、原因和时间。删除申请时级联删除其状态历史。

### 5.3 `WorkOrder`

实际维修任务的核心记录。

| 关键字段                      | 类型            | 说明                       |
| ----------------------------- | --------------- | -------------------------- |
| `workOrderNo`                 | String          | 工单业务编号，唯一         |
| `createdById`                 | String          | 创建工单的管理员           |
| `roomId`、`publicAreaId`      | String?         | 维修位置，业务层要求二选一 |
| `repairTypeId`                | String          | 确认后的维修类型           |
| `priority`                    | Priority        | 工单优先级                 |
| `status`                      | WorkOrderStatus | 当前状态                   |
| `estimatedDurationMinutes`    | Int             | 创建工单时的估计快照       |
| `scheduledDurationMinutes`    | Int?            | 排期使用的时长             |
| `actualRepairDurationMinutes` | Int?            | 有效维修总分钟数           |
| `estimatedResolutionAt`       | DateTime?       | 预计解决时间               |
| `targetCompletionAt`          | DateTime?       | 目标完成时间               |
| `version`                     | Int             | 乐观并发版本，默认 1       |
| `closedAt`                    | DateTime?       | 验收通过后的关闭时间       |

工单关联申请、维修计划、技能与配件要求、派工、执行记录、验收、状态历史、配件预留、推荐运行和时长学习记录。

### 5.4 `RequestWorkOrder`

申请与工单的关联表。保存关联人、原因、关联时间、有效标记和解除时间。它允许多个独立申请关联到同一工单。

### 5.5 `RepairPlan`

工单的一对一维修计划。保存计划人、排期开始与结束时间、配件就绪状态、技能就绪状态和计划备注。`workOrderId` 唯一。

## 6. 维修分类、技能与时长

### 6.1 `RepairCategory`

维修大类主数据。`code` 唯一，关联维修类型和报修申请。

### 6.2 `RepairType`

具体维修类型。`code` 唯一，属于一个维修类别，并包含默认优先级。关联所需技能、工单和一对一时长档案。

### 6.3 `Skill`

维修技能主数据。`code` 唯一，关联维修类型要求、维修人员技能和工单技能快照。

### 6.4 `RepairTypeSkill`

维修类型与技能的关联。`repairTypeId` 和 `skillId` 组成唯一键，`required` 表示是否必需，`weight` 保存设计权重。

### 6.5 `MaintenanceWorkerProfile`

维修人员业务档案。每个用户最多一条档案。

| 关键字段          | 类型    | 说明                         |
| ----------------- | ------- | ---------------------------- |
| `userId`          | String  | 关联用户，唯一               |
| `externalStaffId` | String? | 外部员工编号，可空且唯一     |
| `homeDormitoryId` | String? | 常驻宿舍，用于地点评分       |
| `active`          | Boolean | 是否参与派工                 |
| `maxDailyMinutes` | Int     | 每日最大工作分钟数，默认 480 |

### 6.6 `WorkerSkill`

维修人员技能。`workerProfileId` 和 `skillId` 组成唯一键。`proficiency` 表示熟练度，`certified` 表示是否认证，`validUntil` 表示有效期。

### 6.7 `WorkerAvailability`

维修人员可用时间段。保存开始、结束、状态、来源和备注。同一人员相同起止时间不能重复。

### 6.8 `WorkOrderSkillRequirement`

工单创建时复制的技能要求快照。`workOrderId` 和 `skillId` 组成唯一键。后续维修类型配置变化不会改变历史工单要求。

### 6.9 `RepairTimeProfile`

每种维修类型的一对一时长档案。

| 关键字段                 | 类型     | 说明                 |
| ------------------------ | -------- | -------------------- |
| `initialEstimateMinutes` | Int      | 初始估计分钟数       |
| `currentEstimateMinutes` | Int      | 当前用于新工单的估计 |
| `sampleCount`            | Int      | 已学习样本数         |
| `averageDurationMinutes` | Float?   | 历史平均值           |
| `medianDurationMinutes`  | Float?   | 历史中位数           |
| `ewmaAlpha`              | Float    | EWMA 系数，默认 0.2  |
| `lastUpdatedAt`          | DateTime | 最近一次学习时间     |

当前实现对前四个有效样本保留受保护的当前估计，第五到第十个样本逐步提高本次样本的有效 EWMA 系数，之后使用完整 EWMA。这样既保护新档案的初始值，也不会把升级前已经学习出的估计回退到初始值。至少存在五个历史有效样本后，低于历史中位数一半或高于两倍中位数的样本会标记为 `OUTLIER_REJECTED`，不改变档案统计。

### 6.10 `RepairTimeProfileUpdate`

每次时长学习的审计记录。保存旧估计、实际时长、新估计、更新后的样本数、算法和系数。`sourceWorkOrderId` 唯一，保证同一工单最多产生一次学习更新。

## 7. 配件与库存

### 7.1 `Part`

配件主数据。`code` 唯一，保存名称、单位、分类和启用状态。

### 7.2 `InventoryLocation`

库存地点。`code` 唯一，可以关联一栋宿舍，也可以表示集中仓库。

### 7.3 `InventoryStock`

某一配件在某一库存地点的库存。

| 关键字段           | 类型 | 说明         |
| ------------------ | ---- | ------------ |
| `quantityOnHand`   | Int  | 账面现有数量 |
| `quantityReserved` | Int  | 已预留数量   |
| `reorderLevel`     | Int  | 补货阈值     |

`inventoryLocationId` 与 `partId` 组成唯一键。可用数量由业务逻辑根据现有量和预留量计算。

### 7.4 `WorkOrderPartRequirement`

工单配件需求。`workOrderId` 与 `partId` 组成唯一键，保存需求数量、是否必需和备注。

### 7.5 `PartReservation`

正式派工时创建的库存预留。保存工单、库存行、数量、状态、预留时间和释放时间。验收或消耗过程会更新预留状态并释放未使用数量。

## 8. 派工、执行与验收

### 8.1 `DispatchRecommendationRun`

一次派工推荐运行。保存工单、发起管理员、算法版本、生成时间和上下文快照。关联本次运行产生的候选人。

### 8.2 `DispatchCandidate`

派工候选评分快照。

| 关键字段              | 类型  | 说明           |
| --------------------- | ----- | -------------- |
| `rank`                | Int   | 排名           |
| `skillScore`          | Float | 技能得分       |
| `availabilityScore`   | Float | 可用时间得分   |
| `workloadScore`       | Float | 工作量得分     |
| `locationScore`       | Float | 地点得分       |
| `partsReadinessScore` | Float | 配件就绪得分   |
| `totalScore`          | Float | 加权总分       |
| `explanation`         | Json? | 可解释评分明细 |

同一推荐运行中，每位维修人员只能出现一次。

### 8.3 `WorkAssignment`

正式派工记录。保存工单、维修人员、派工管理员、状态、排期、备注和结束时间。当前 Schema 没有约束同一工单只能存在一条 `ACTIVE` 派工，服务层需要承担该规则，并发场景仍存在重复活动派工的风险。

### 8.4 `RepairRecord`

维修执行会话。

| 关键字段               | 类型               | 说明                   |
| ---------------------- | ------------------ | ---------------------- |
| `startedAt`、`endedAt` | DateTime           | 会话开始和结束时间     |
| `actualRepairMinutes`  | Int?               | 已结束会话的有效分钟数 |
| `result`               | RepairRecordResult | 当前或结束结果         |
| `workDescription`      | String             | 维修工作说明           |
| `pauseReason`          | String?            | 暂停或等待配件原因     |

未结束会话使用 `IN_PROGRESS`。暂停和等待配件期间不会以维修会话形式累计有效时长。

### 8.5 `PartConsumption`

某次维修记录中的实际配件消耗。保存配件、可选库存来源、数量和消耗时间。

### 8.6 `VerificationRecord`

管理员验收记录。保存工单、验收人、通过或失败结果、备注和验收时间。一个工单可以有多次验收记录，以保留失败和返工历史。

### 8.7 `WorkOrderStatusHistory`

工单状态变化记录。保存原状态、目标状态、操作人、原因和时间。

## 9. 附件、通知与审计

### 9.1 `Attachment`

附件元数据。文件内容保存在 `storage/attachments`，数据库保存上传人、业务归属、类型、原始文件名、唯一存储键、MIME 类型和字节数。附件可以关联报修申请、维修记录或验收记录。

### 9.2 `Notification`

站内通知。保存接收人、类型、标题、正文、可选前端路由、已读时间和创建时间。`readAt` 为空表示未读。

### 9.3 `AuditEvent`

业务审计事件。保存可选操作人、动作、实体类型、实体 ID、操作前数据、操作后数据、附加元数据和时间。删除用户后，历史事件保留，`actorId` 置空。

## 10. 关键关系

| 主体                 | 关系                 | 目标                                              |
| -------------------- | -------------------- | ------------------------------------------------- |
| 学生用户             | 一对多               | `Occupancy`、`MaintenanceRequest`、`Notification` |
| `MaintenanceRequest` | 多对多，通过关联实体 | `WorkOrder`                                       |
| `WorkOrder`          | 一对一               | `RepairPlan`                                      |
| `RepairType`         | 一对一               | `RepairTimeProfile`                               |
| `RepairType`         | 多对多，通过关联实体 | `Skill`                                           |
| 维修人员档案         | 多对多，通过关联实体 | `Skill`                                           |
| `WorkOrder`          | 一对多               | 派工、维修记录、验收、状态历史、配件预留          |
| 推荐运行             | 一对多               | `DispatchCandidate`                               |
| 同步任务             | 一对多               | `SyncLog`                                         |

## 11. 删除策略

- 强依赖子记录通常使用 `Cascade`，例如用户会话、申请状态历史、工单计划和推荐候选。
- 需要保留业务历史或防止主数据被误删的关系通常使用 `Restrict`，例如工单创建人、维修类型、配件和派工人员。
- 可选引用在主记录删除后可以使用 `SetNull`，例如审计操作人、公共区域楼层和配件消耗的库存来源。

删除策略只能处理关系完整性。生产数据清理还需要结合审计、隐私和保留期限制定独立规则。

## 12. 迁移

当前仓库包含四个迁移。

| 迁移                      | 作用                                       |
| ------------------------- | ------------------------------------------ |
| `init_dormfix_core`       | 建立核心 Schema                            |
| `step5_repair_execution`  | 增加维修执行阶段所需的枚举变化             |
| `step8_auth_sessions`     | 增加数据库认证会话                         |
| `active_assignment_guard` | 清理历史重复并约束每张工单最多一条活动派工 |

修改 Schema 时应创建非破坏性迁移，并在迁移前备份重要数据。开发和演示环境不应使用 `prisma migrate reset` 清空数据库。
