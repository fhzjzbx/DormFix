# DormFix 系统架构说明

## 1. 文档目的

DormFix 是面向高校宿舍报修场景的课程项目原型。系统覆盖学生提交报修、宿舍管理员审核与派工、维修人员执行维修、管理员现场验收，以及通知、审计、统计和外部数据同步。

本文说明当前代码已经实现的架构。架构结论以仓库中的源代码、Prisma Schema 和运行脚本为依据。

## 2. 架构目标

系统设计重点包括以下内容。

- 保留学生原始报修记录，并将实际维修任务建模为独立工单。
- 按学生、宿舍管理员和维修人员划分功能与数据权限。
- 将人员技能、排班、配件库存和维修时长纳入派工与执行流程。
- 记录关键状态变化、操作审计和通知，便于追踪维修过程。
- 通过适配器隔离校内外部系统，使课程原型可以使用模拟数据运行。
- 保持单体部署的简洁性，同时按业务模块划分后端代码。

## 3. 总体架构

DormFix 采用前后端分离的模块化单体架构。React 单页应用负责交互与角色页面，Express 应用提供统一 REST API，Prisma 负责数据访问，PostgreSQL 保存业务数据。附件保存在服务端本地目录中，数据库只保存附件元数据。

```mermaid
flowchart TD
    U["学生、宿舍管理员、维修人员"] --> W["React Web 应用<br/>端口 5173"]
    W -->|"HTTP(S) / JSON / Bearer Token"| A["Express API<br/>端口 3000"]
    A --> M["业务模块与集成适配器"]
    M --> P["Prisma 数据访问层"]
    P --> D[("PostgreSQL<br/>端口 5432")]
    M --> F["本地附件目录"]
    M --> X["Housing、Staff、Calendar、Inventory<br/>Mock Adapters"]
```

当前原型的主要运行组件如下。

| 组件     | 实现                                | 职责                                      |
| -------- | ----------------------------------- | ----------------------------------------- |
| Web 前端 | React 19、React Router 7、Vite 8    | 登录、角色导航、表单、业务页面和 API 调用 |
| API 服务 | Express 5、TypeScript               | 路由、认证、权限校验、业务规则和错误处理  |
| 数据访问 | Prisma Client 7、PostgreSQL Adapter | 事务处理、查询和持久化                    |
| 数据库   | PostgreSQL 18                       | 保存主数据、业务记录、会话、审计和通知    |
| 附件存储 | `storage/attachments`               | 保存报修现场图片                          |
| 外部集成 | 四个 Mock Adapter                   | 模拟宿舍、人事、排班和库存系统            |

## 4. 模块化单体

后端以一个 Express 进程运行，各业务模块位于 `apps/api/src/modules`。模块通常按照 routes、controller、service、repository 和 schema 分层。路由层负责请求入口和角色限制，service 层执行状态检查及对象级授权，repository 层通过 Prisma 访问数据库。

| 模块                  | 主要职责                                          |
| --------------------- | ------------------------------------------------- |
| `auth`                | 登录、双 Token 会话、刷新轮换、登出和当前用户查询 |
| `maintenance-request` | 学生报修、重复报修提示、管理员审核                |
| `work-order`          | 工单创建、申请关联、详情和配件计划                |
| `repair-planning`     | 维修计划与动态时长估计                            |
| `dispatch`            | 候选人评分、派工确认、排期和配件预留              |
| `repair-execution`    | 开始、暂停、恢复、等待配件、完工和配件消耗        |
| `verification`        | 管理员验收、返工、关闭工单和时长学习              |
| `integration`         | 外部系统同步任务、映射和同步日志                  |
| `notification`        | 通知查询、未读计数和已读处理                      |
| `audit`               | 管理员审计事件查询                                |
| `operations`          | 运营异常扫描与告警                                |
| `analytics`           | 报修量、工单量、维修时长和估计误差统计            |
| `attachment`          | 报修图片上传与鉴权下载                            |
| `navi`                | 本地意图识别和角色范围内的页面导航建议            |
| `master-data`         | 学生表单上下文和配件目录                          |

`staff-skill`、`occupancy` 和 `inventory` 目录目前没有挂载到 `app.ts`。相关能力由集成模块、主数据模块和业务模块内部代码承担。这三个目录不属于当前可达的 API 边界。

## 5. 前端结构

前端入口位于 `apps/web/src/main.tsx`，使用 `BrowserRouter` 加载应用。`AuthProvider` 负责恢复会话，`Protected` 组件根据登录状态和角色控制页面访问，`AppShell` 提供统一布局与导航。

路由按角色分成四个区域。

| 路由区域     | 允许角色             | 主要功能                       |
| ------------ | -------------------- | ------------------------------ |
| `/student/*` | `STUDENT`            | 提交报修、查看申请、通知       |
| `/admin/*`   | `HOUSING_ADMIN`      | 审核、工单、派工与验收         |
| `/system/*`  | `SYSTEM_ADMIN`       | 运营、集成、统计与审计         |
| `/worker/*`  | `MAINTENANCE_WORKER` | 任务、排期、维修执行和历史记录 |

前端通过 `apps/web/src/app/api.ts` 统一发送 API 请求。访问令牌通过 `Authorization: Bearer` 请求头提交。接口返回 401 时，客户端尝试使用刷新令牌轮换会话，刷新失败后清除本地会话。

页面实现已按角色和业务拆分到 `apps/web/src/features`；`pages.tsx` 仅作兼容性导出入口。API 失败通过页面错误区或全局错误条显示，不再将 403 或网络错误静默转换为空数据。

## 6. 核心领域模型

数据库模型可以分为六组。

| 领域       | 关键模型                                                                                                         |
| ---------- | ---------------------------------------------------------------------------------------------------------------- |
| 用户与宿舍 | `User`、`AuthSession`、`Dormitory`、`Floor`、`Room`、`PublicArea`、`Occupancy`                                   |
| 报修与工单 | `MaintenanceRequest`、`RequestStatusHistory`、`WorkOrder`、`RequestWorkOrder`、`RepairPlan`                      |
| 人员与派工 | `Skill`、`WorkerSkill`、`WorkerAvailability`、`DispatchRecommendationRun`、`DispatchCandidate`、`WorkAssignment` |
| 配件与库存 | `Part`、`InventoryStock`、`WorkOrderPartRequirement`、`PartReservation`、`PartConsumption`                       |
| 执行与学习 | `RepairRecord`、`VerificationRecord`、`RepairTimeProfile`、`RepairTimeProfileUpdate`                             |
| 支撑能力   | `ExternalEntityMapping`、`SyncJob`、`SyncLog`、`Attachment`、`Notification`、`AuditEvent`                        |

`MaintenanceRequest` 保存学生的独立申请，`WorkOrder` 表示实际执行的维修任务。两者通过 `RequestWorkOrder` 关联，因此多个位置和维修类型相同的公共区域申请可以合并到同一工单，同时保留每位学生的原始申请。

## 7. 核心业务流程

```mermaid
flowchart TD
    R["学生提交 MaintenanceRequest"] --> V["管理员审核"]
    V -->|"拒绝"| RJ["申请结束"]
    V -->|"接受"| O["创建或关联 WorkOrder"]
    O --> P["生成 RepairPlan"]
    P --> D["推荐并确认派工"]
    D --> E["维修人员执行维修"]
    E --> C["报告完成"]
    C --> Q["管理员现场验收"]
    Q -->|"未通过"| E
    Q -->|"通过"| CL["关闭工单并更新时长档案"]
```

维修人员只能将工单推进到 `COMPLETED`。工单必须由宿舍管理员验收通过后才能进入 `CLOSED`。验收失败时，工单返回维修流程，已有执行记录和验收记录继续保留。

有效维修时长由已经结束的维修会话累计。暂停和等待配件的时间不计入有效时长。只有验收通过并关闭的工单可以更新 `RepairTimeProfile`，同一工单只处理一次。前四个有效样本保留受保护的当前估计，第五到第十个样本逐步提高有效 EWMA 系数，之后使用完整 EWMA。升级前已经学习出的估计不会被拉回初始值。样本数量达到条件后，明显偏离历史中位数的记录会保留审计信息，但不会改变时长档案。工单创建时保存当时的预计时长，新样本不会覆盖历史工单的估计快照。

## 8. 派工设计

派工模块提供可解释的候选人排序，管理员负责最终确认。推荐评分采用以下权重。

| 因素       | 权重 |
| ---------- | ---- |
| 技能匹配   | 40%  |
| 可用时间   | 25%  |
| 当前工作量 | 20%  |
| 地点       | 10%  |
| 配件就绪   | 5%   |

技能资格、排期冲突和配件就绪同时作为派工门槛。正式派工时会重新检查条件，随后创建 `WorkAssignment`、更新维修计划并预留配件。推荐运行及候选明细会写入数据库，用于解释评分结果和保留决策依据。

## 9. 认证与授权

系统使用数据库会话和双 Token 认证。密码通过 scrypt 加盐散列，数据库只保存访问令牌和刷新令牌的 SHA-256 摘要。刷新操作会轮换两种令牌，旧刷新令牌重用会触发会话撤销。

会话的 `lastUsedAt` 默认最多每五分钟更新一次。高频页面请求仍会执行令牌与会话校验，但不会为每个请求产生一次会话写入。

权限控制分为两层。

- 路由层根据用户角色限制接口访问。
- 业务层根据住宿关系、申请所有权、当前派工关系等信息执行对象级授权。

学生访问私人房间的报修信息时，系统会核对当前 `Occupancy`。维修人员只能操作分配给自己的任务。管理员承担审核、正式派工和验收职责。

`HOUSING_ADMIN` 负责改变报修、工单、派工和验收状态。`SYSTEM_ADMIN` 只访问运营异常、外部集成、统计和审计，无法调用宿舍业务写接口。种子数据和最终 E2E 覆盖独立的系统管理员账号及其 403 边界。

申请审核使用状态条件更新，验收和正式派工使用工单 `version` 执行比较并交换。派工还受 PostgreSQL 部分唯一索引保护：每张工单最多一条 `ACTIVE` 的 `WorkAssignment`。

登录按 IP 与邮箱组合限制失败尝试，超限返回 429。Bearer Token 不使用 Cookie，因此 CORS 不开启 credentials。登录页不预填开发密码。

## 10. 外部系统集成

DormFix 为四类外部系统定义了适配器。

| 外部系统  | 同步数据                 |
| --------- | ------------------------ |
| Housing   | 宿舍、房间和住宿关系     |
| Staff     | 维修人员档案和技能       |
| Calendar  | 排班、请假和可用时间     |
| Inventory | 配件、库存地点和库存数量 |

课程原型使用 Mock Adapter，没有连接学校生产系统。外部实体与本地实体通过 `ExternalEntityMapping` 对应，每次同步使用 `SyncJob` 和 `SyncLog` 记录过程与结果。适配器边界使后续真实连接器可以替换模拟实现，而不需要改写核心维修模块。

## 11. 通知、审计与运营监控

通知模块向不同角色提供站内消息。审计模块记录关键业务操作，并向管理员提供查询入口。运营扫描器识别计划晚于目标时间、错过排期、长时间等待配件和验收积压四类异常。开发环境默认不自动运行后台扫描，测试或演示时可以显式触发，以保持结果稳定。

Navi 使用本地朴素贝叶斯分类器识别中英文导航意图。它只返回当前角色允许访问的页面建议，没有创建报修、派工、修改维修状态或关闭工单的写入能力。审计记录保存意图代码、置信度和目标路由，不保存用户问题原文。

## 12. 部署与运行边界

开发环境由 Vite、Express 和 PostgreSQL 三个进程组成。PostgreSQL 通过 Docker Compose 启动并使用命名数据卷保存数据。前端默认运行在 5173 端口，API 默认运行在 3000 端口，数据库默认映射到 5432 端口。派工负荷按 `BUSINESS_TIME_ZONE`（默认 `Asia/Shanghai`）切分业务日。

系统目前是课程原型，存在以下部署边界。

- 外部系统均为模拟适配器。
- 附件保存在单台 API 主机的本地目录，不支持多实例共享。
- 没有消息队列、分布式缓存和独立任务调度服务。
- 已有包含 PostgreSQL 服务的 GitHub Actions CI；尚无生产发布、集中日志和监控。
- 统计结果来自本地原型数据，不代表学校生产环境指标。

## 13. 主要架构决策

采用模块化单体可以降低课程原型的部署和调试成本，同时保留清晰的业务边界。报修申请与工单分离后，系统既能保留每位学生的原始记录，也能合并公共区域的重复申请。派工被设计为决策支持功能，评分结果可以解释和追踪，最终责任仍由宿舍管理员承担。真实外部系统不可用时，适配器与同步日志为数据边界提供了可运行的替代实现。

更完整的模块化单体决策记录见 `docs/architecture/ADR/ADR-001-modular-monolith.md`，接口清单见 `docs/api/API_OVERVIEW.md`，数据库模型说明见 `docs/database/STEP2_DATABASE_MODEL.md`。
