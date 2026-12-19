# DormFix

DormFix 是一个面向高校宿舍的报修协调平台。它把学生提交的问题转化为可审核、可派工、可执行、可验收和可追踪的维修任务，覆盖学生、宿舍管理员、系统管理员和维修人员四类角色。

项目基线为 **DormFix 1.4.0**。当前实现面向课程原型和答辩演示，已经完成从报修申请到工单关闭的主要业务闭环。

## 项目解决的问题

传统宿舍报修通常只记录一条文字申请，后续的审核、人员安排、配件准备、维修过程和验收结果容易分散在不同记录中。DormFix把这些信息组织在同一条工单链路中，让不同角色在同一个系统里协作。

系统重点解决以下问题：

- 学生如何提交包含位置、类别、描述和证据的报修申请。
- 多个学生针对同一公共区域问题报修时，如何保留独立申请并共享维修工单。
- 管理员如何根据人员技能、排班、工作负荷、位置和配件准备情况安排维修人员。
- 维修人员如何记录开始、暂停、恢复、配件消耗和完成情况。
- 管理员如何进行现场验收，并在失败后发起返工。
- 学生如何查看维修进度和最终处理结果。
- 系统如何通过通知、统计和审计记录复核每个关键动作。

## 角色与主要功能

### 学生

- 查看当前入住和可报修位置。
- 提交报修申请并上传证据。
- 查看相似公共区域报修提示。
- 查看自己的报修、关联工单和处理进度。
- 接收审核、派工、维修完成、验收和关闭通知。

### 宿舍管理员

- 审核学生报修申请。
- 将多个相关申请关联到一个共享工单。
- 创建维修计划并确认所需配件。
- 生成派工候选人及其评分理由。
- 确认维修人员和预约时间。
- 进行现场验收。
- 验收失败时要求返工，验收通过后关闭工单。

### 维修人员

- 查看分配给自己的维修任务。
- 查看问题位置、描述、证据和维修计划。
- 开始、暂停、恢复和完成维修。
- 记录实际使用的配件。
- 接收新任务和返工通知。
- 查看历史维修记录。

### 系统管理员

- 查看住宿、人员、排班和库存同步结果。
- 查看运行统计、异常任务和审计日志。
- 检查外部映射和同步任务。
- 维护系统运行状态。
- 不能审核学生报修、执行派工或进行维修验收。

## 核心业务流程

```text
学生提交报修
    ↓
管理员审核申请
    ↓
创建或关联共享工单
    ↓
生成派工建议并确认维修人员
    ↓
维修人员开始、暂停、恢复并完成维修
    ↓
管理员验收
    ├── 验收失败 → 返工 → 再次验收
    └── 验收通过 → 关闭工单
    ↓
学生查看最终进度
```

`MaintenanceRequest` 和 `WorkOrder` 是两个不同的业务对象。报修申请保存学生的原始诉求和证据，工单负责组织维修人员、配件、时间和验收过程。多个独立申请可以关联到同一个共享工单，原始申请不会被删除。

## 主要设计

### 模块化单体架构

前端使用 React、TypeScript 和 Vite，后端使用 Node.js、Express 和 TypeScript。业务代码按模块组织在同一个应用中，便于课程原型部署和事务处理。

```text
React / TypeScript / Vite
        ↓
Express REST API
        ↓
认证、权限、报修、工单、派工、维修、验收、通知、统计、审计
        ↓
Prisma
        ↓
PostgreSQL
```

住宿、人员、排班和库存通过可替换的 Adapter 接入。当前课程原型使用 Mock Adapter 验证同步和派工规则，核心业务服务不直接依赖某个学校系统的具体接口。

### 派工推荐

系统从以下维度生成候选人排序：

- 技能匹配
- 可用时间
- 工作负荷
- 位置匹配
- 配件准备

评分用于提供可解释的排序结果。技能不匹配、时间冲突和配件不可用等条件会作为硬约束处理，管理员仍然拥有最终确认权。

### 维修时间学习

系统只累计有效维修会话时间，暂停和等待配件不会被当作实际维修时间。工单关闭后，实际维修数据用于更新问题类别的估计时长，新工单保存创建时的估时快照。

### 验收和审计

维修人员提交完成后，工单进入待验收状态。只有管理员验收通过后，工单才可以关闭。失败验收会记录原因并触发返工。登录、报修、审核、派工、维修、暂停、恢复、完成、验收失败、返工和关闭都会写入审计事件。

## 技术栈

- React
- TypeScript
- Vite
- Node.js
- Express
- PostgreSQL
- Prisma
- Docker Compose
- npm workspaces
- PowerShell验收脚本

## 项目结构

```text
apps/web                 React 前端
apps/api                 Express API 和业务模块
prisma                   数据模型、迁移和种子数据
scripts                  Windows 启动、验证和最终验收脚本
docs                     架构、API、测试、AI反思和提交材料
storage                  本地受控附件存储
docker-compose.yml       PostgreSQL 开发数据库
```

## Windows 本地运行

环境要求：

- Windows PowerShell
- Node.js 22.12 或更高版本
- Docker Desktop
- npm

在项目根目录执行：

```powershell
cd D:\DormFix
Copy-Item .env.example .env
npm install
npm run db:up
npm run db:migrate:deploy
npm run db:generate
npm run db:seed
npm run dev
```

启动后访问：

- Web：http://localhost:5173
- API：http://localhost:3000
- 健康检查：http://localhost:3000/api/health

健康检查返回 `status: ok` 后，打开Web地址进行登录。

## 本地演示账号

本地种子账号统一使用开发密码 `DormFix123!`。

| 角色       | 邮箱                         |
| ---------- | ---------------------------- |
| 学生       | `student1@dormfix.local`     |
| 宿舍管理员 | `admin1@dormfix.local`       |
| 系统管理员 | `system.admin@dormfix.local` |
| 维修人员   | `worker.wang@dormfix.local`  |
| 维修人员   | `worker.li@dormfix.local`    |

这些账号只用于本地开发和演示，不要用于生产环境。

## 验证项目

执行完整工程验证：

```powershell
npm run verify
```

该命令包含数据库校验、Prisma Client生成、Lint、Prettier检查、类型检查、单元测试、数据库集成测试、生产构建和API启动检查。

执行最终四角色验收：

```powershell
npm run final:preflight
npm run test:final
```

通过时，终端最后会显示：

```text
FINAL E2E PASSED
```

当前已确认的最终E2E Run ID为 `1AE65961`。

## 已完成范围与工程边界

当前课程原型已经验证四角色业务闭环、外部同步边界、派工推荐、维修执行、失败验收、返工、通知、统计、审计和权限回归。

以下内容仍属于后续生产化工作：

- 真实学校住宿、人员、排班和库存系统API接入。
- 生产级调度器、实时监控和告警。
- 复杂采购、供应商和跨仓库流程。
- 复杂维修人员改派和取消报修流程。
- 大规模压力测试和真实学校系统联调。

## 文档入口

- `docs/architecture/architecture.md`：系统架构。
- `docs/architecture/ADR/ADR-001-modular-monolith.md`：模块化单体决策记录。
- `docs/architecture/TEACHER_FEEDBACK_TRACEABILITY.md`：教师反馈与系统设计的对应关系。
- `docs/api/API_OVERVIEW.md`：API概览。
- `docs/api/api-spec.md`：API细节。
- `docs/database/data-dictionary.md`：数据库数据字典。
- `docs/testing/test-plan.md`：测试计划。
- `docs/testing/FINAL_ACCEPTANCE_TEST.md`：最终验收测试。
- `docs/ai-reflection/ai-tools-reflection.md`：AI工具使用与反思。
- `docs/final/FINAL_SUBMISSION_MANIFEST.md`：最终提交材料清单。

## 数据和安全边界

- 不要提交实际 `.env` 文件或真实密钥。
- 不要提交 `node_modules`、`dist`、Prisma生成文件或运行时附件。
- 不要在演示环境执行 `docker compose down -v`。
- 不要执行 `prisma migrate reset`。
- 不要使用 `git reset --hard` 覆盖现有工作。

## 许可证和项目状态

本项目是课程系统分析与设计项目，当前版本为课程原型和答辩演示版本。
