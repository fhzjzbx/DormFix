# DormFix · 宿舍报修管理系统

DormFix 让学生、宿舍管理员和维修人员围绕同一张工单协作。学生可以查看自己的报修进度，管理员负责审核、派工和验收，维修人员记录工时和配件用量。系统管理员维护住宿、人员、排班和库存数据。

例如，两名学生先后报修同一处走廊灯具。管理员可以把两份申请关联到同一张工单，即使工单已经派给师傅，也能保留每个人的报修记录。师傅只需处理一次，两名学生都能从各自的申请查看进度。

## 业务流程

| 环节       | 主要操作                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------ |
| 学生报修   | 按寝室、电梯间、走廊、公共卫生间或茶水间选择故障，填写描述并上传照片。表单在当前浏览器按账号保存草稿。             |
| 审核与关联 | 宿舍管理员核对位置、故障和证据，选择新建工单或关联已有工单。公共区域的重复提示仅展示问题名称、提交时间和处理状态。 |
| 派工与排期 | 管理员确认配件计划，结合技能、班次、工作负荷、位置和库存选择师傅，设置低、中、高或紧急四档优先级。                 |
| 维修与用料 | 师傅记录开工、暂停、恢复和完工。配件不足时可申请追加，管理员批准后预留库存。完工时按实际用量扣减，释放剩余预留。   |
| 验收与返工 | 管理员现场验收，通过后关闭工单。需要返工时记录原因，师傅再次维修并提交验收。                                       |

寝室报修可以按 5 分钟间隔选择方便上门的时段。公共区域由管理员直接排期。系统按实际维修会话累计工时，关闭工单后更新同类故障的参考时长，历史工单保留原估时。

## 本地运行

安装 Node.js 22.12 或更高版本、npm 和 Docker Desktop。以下命令适用于 Windows PowerShell，使用 Docker Compose 启动 PostgreSQL 18，前后端直接在本机运行。

### 首次启动

```powershell
git clone https://github.com/fhzjzbx/DormFix.git
Set-Location DormFix
npm.cmd ci
npm.cmd run env:sync
npm.cmd run db:up
docker compose ps
```

等到 `postgres` 的状态显示为 `healthy`，再初始化开发数据库。

```powershell
npm.cmd run db:generate
npm.cmd run db:migrate:deploy
npm.cmd run db:seed
npm.cmd run dev
```

打开 [Web 首页](http://localhost:5173) 登录。可通过 [API 健康检查](http://localhost:3000/api/health) 确认后端状态。默认端口为前端 `5173`、API `3000`、数据库 `5432`。

### 再次启动与升级

日常启动只需运行 `npm.cmd run db:up`，等数据库就绪后运行 `npm.cmd run dev`。按 `Ctrl+C` 停止前后端，使用 `npm.cmd run db:down` 停止数据库并保留数据卷。

更新已有环境时，先备份数据库和附件，核对 `.env` 中的数据库连接。更新依赖后执行 `db:generate` 和 `db:migrate:deploy`。如需补齐演示账号、故障类型和配件目录，再对开发库运行 `db:seed`。该命令会更新部分演示账号的密码和状态。

## 本地演示账号

下列账号由开发种子数据创建，默认密码为 `DormFix123!`，仅供本地演示。需要同时操作多个角色时，请使用不同的浏览器配置文件。

| 角色       | 邮箱                         |
| ---------- | ---------------------------- |
| 学生       | `student1@dormfix.local`     |
| 宿舍管理员 | `admin1@dormfix.local`       |
| 系统管理员 | `system.admin@dormfix.local` |
| 王师傅     | `worker.wang@dormfix.local`  |
| 李师傅     | `worker.li@dormfix.local`    |
| 赵师傅     | `worker.zhao@dormfix.local`  |
| 陈师傅     | `worker.chen@dormfix.local`  |
| 孙师傅     | `worker.sun@dormfix.local`   |
| 周师傅     | `worker.zhou@dormfix.local`  |

## 项目结构

前端使用 React、TypeScript 和 Vite。后端采用 Express 模块化单体架构，通过 Prisma 访问 PostgreSQL。住宿、人员、排班和库存同步使用本地模拟适配器。附件保存在本机受控目录。

| 路径                                                   | 内容                                         |
| ------------------------------------------------------ | -------------------------------------------- |
| [apps/web/src](apps/web/src)                           | 角色页面、导航、表单与样式                   |
| [apps/api/src/modules](apps/api/src/modules)           | 报修、工单、派工、库存、维修和验收等业务逻辑 |
| [apps/api/src/integrations](apps/api/src/integrations) | 外部数据适配器                               |
| [prisma/schema.prisma](prisma/schema.prisma)           | 数据模型与约束                               |
| [prisma/migrations](prisma/migrations)                 | 数据库迁移                                   |
| [prisma/seed](prisma/seed)                             | 开发环境的基础数据与演示账号                 |
| [scripts](scripts)                                     | 启动、环境检查和流程测试                     |
| [apps/api/tests](apps/api/tests)                       | 单元测试和数据库集成测试                     |

## 验证

在项目根目录执行以下命令。完整验证会应用迁移并运行数据库集成测试，请先确认 `.env` 指向开发或测试数据库。

```powershell
npm.cmd run verify
```

[持续集成](.github/workflows/ci.yml) 会在独立数据库上初始化数据，并检查 Prisma 模型、代码规范、格式、类型、单元测试、集成测试、构建和 API 启动。

### 浏览器流程测试

Windows 下需安装 PowerShell 7 和 Chrome。数据库连接须指向本机，账号需有建库权限。脚本创建独立的临时数据库，执行四角色业务流程和浏览器交互测试，结束后清理测试库。Chrome 安装在自定义位置时，可通过 `CHROME_PATH` 指定可执行文件。

```powershell
npm.cmd run build
node --import tsx scripts/verify-workflow.mjs
```

配置模板见 [.env.example](.env.example)。实际环境变量、上传附件和测试截图均保留在本地。
