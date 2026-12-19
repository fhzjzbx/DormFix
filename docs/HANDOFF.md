# DormFix 最新交接说明

## 1. 当前状态

DormFix 是 System Analysis and Design 课程项目，已经形成可运行的完整原型。项目覆盖学生报修、管理员审核、工单和派工、维修执行、现场验收、通知、审计、统计和外部系统同步。

根项目版本为 `1.4.0`。当前代码使用 React、Express、Prisma 和 PostgreSQL，后端采用模块化单体架构。

## 2. 已完成的交付内容

- Step 1 到 Step 13 的业务实现。
- 学生、宿舍管理员、系统管理员和维修人员四类角色。
- 密码登录、双 Token 会话、刷新轮换和会话撤销。
- 报修图片、重复报修提示和多申请关联工单。
- 技能、排班、工作量、地点和配件感知的派工推荐。
- 维修会话、暂停、等料、配件消耗和有效时长统计。
- 失败验收、返工、通过验收和工单关闭。
- 冷启动保护、异常样本过滤和 EWMA 时长学习。
- Housing、Staff、Calendar 和 Inventory Mock Adapter。
- 通知、审计、运营异常、统计和 Navi 导航。
- 架构、ADR、API、数据字典、测试计划、变更记录和 AI 反思文档。

## 3. 接手后完成的工程改进

- 修复构建后的 API 无法由 Node.js 启动的问题。
- 增加 `npm run verify` 和生产 API 启动冒烟测试。
- 统一 `SYSTEM_ADMIN` 的前端、Navi 和后端权限。
- 增加系统管理员种子账号 `system.admin@dormfix.local`。
- 将派工日工作量改为按可配置业务时区统计。
- 增加时长学习冷启动和异常样本保护。
- 增加申请审核和正式派工的并发保护。
- 对会话 `lastUsedAt` 写入进行节流。
- 将 Step 3 到 Step 7 测试迁移到 Bearer Token。
- 增加 15 项时区、时长学习、登录限流和编号重试单元测试。
- 增加数据库级单一活动派工约束和集成测试。
- 将前端页面拆分到 feature 目录，补齐显式错误反馈。
- 增加 ESLint、Prettier 和带 PostgreSQL 的 GitHub Actions CI。

## 4. 已验证结果

代码层验证（Lint、格式、类型、15 项单元测试和构建）已经通过。完整验证命令为：

```powershell
npm run verify
```

它覆盖迁移、Prisma Client 生成、Lint、格式、类型检查、15 项单元测试、数据库集成测试、生产构建和生产 API 启动。

Windows 环境已提供四角色版 `FINAL E2E PASSED` 结果，Run ID 为 `263BD5LD`。本次 1.4 又新增了重复审核和重复派工的 409 断言及数据库约束，替换最新文件并应用迁移后需再执行一次最终测试。

## 5. 本地账号

统一开发密码为 `DormFix123!`。

| 角色       | 邮箱                         |
| ---------- | ---------------------------- |
| 学生       | `student1@dormfix.local`     |
| 宿舍管理员 | `admin1@dormfix.local`       |
| 系统管理员 | `system.admin@dormfix.local` |
| 维修人员   | `worker.wang@dormfix.local`  |
| 维修人员   | `worker.li@dormfix.local`    |

这些账号只用于本地演示。

## 6. 更新后的验收流程

在 `D:\DormFix` 中执行以下命令。

```powershell
npm install
npm run verify
npm run db:up
npm run db:migrate
npm run db:generate
npm run db:seed
npm run repair:duration-profiles
npm run final:preflight
npm run dev
```

另开 PowerShell 窗口执行。

```powershell
cd D:\DormFix
npm run test:final
```

最新脚本的第一步应显示 `API/Web health and four role logins`，最后应显示 `FINAL E2E PASSED`。

如果曾运行过会把已有估计重新混入初始值的冷启动版本，`repair:duration-profiles` 会按更新历史重新计算估计链。该命令可以重复执行，第二次运行应显示没有需要修复的档案。

## 7. 仍未实现的功能

- 维修人员改派。
- 学生取消报修。
- 邮件和短信通知。
- 学校生产系统的真实连接器。

这些功能不影响当前课程原型的主流程，但答辩时应明确说明。

## 8. 工程边界

- 数据库集成测试需要已迁移且已种子化的 PostgreSQL。
- 最终 20 步 E2E 使用 PowerShell，适合在 Windows 演示环境执行。
- 外部系统仍为 Mock Adapter，附件仍是单机本地存储。
- 未执行大规模压力测试或真实校级系统联调。

## 9. 数据保护

不要执行以下命令。

```powershell
docker compose down -v
prisma migrate reset
```

它们会删除开发数据库和演示数据。修改 Schema 时应创建非破坏性迁移。

## 10. 关键资料

- `docs/architecture/architecture.md`
- `docs/architecture/ADR/ADR-001-modular-monolith.md`
- `docs/api/api-spec.md`
- `docs/database/data-dictionary.md`
- `docs/testing/test-plan.md`
- `docs/testing/FINAL_ACCEPTANCE_TEST.md`
- `docs/requirements/change-log.md`
- `docs/ai-reflection/ai-tools-reflection.md`
- `scripts/test-final-e2e.ps1`
