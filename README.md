# DormFix · 宿舍报修管理系统

DormFix 让学生、宿舍管理员和维修人员围绕同一张工单协作。学生可以查看自己的报修进度，管理员负责审核、派工和验收，维修人员记录工时和配件用量。系统管理员维护住宿、人员、排班和库存数据。

例如，两名学生先后报修同一处走廊灯具。管理员可以把两份申请关联到同一张工单，即使工单已经派给师傅，也能保留每个人的报修记录。师傅只需处理一次，两名学生都能从各自的申请查看进度。

## 业务流程

| 环节       | 主要操作                                                                                                                                                    |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 学生报修   | 按寝室、电梯间、走廊、公共卫生间或茶水间选择故障，手机可拍照或选图，每单最多 5 张，超过 5 MB 自动压缩，压缩失败会提示重选。表单在当前浏览器按账号保存草稿。 |
| 审核与关联 | 宿舍管理员核对位置、故障和证据，选择新建工单或关联已有工单。公共区域的重复提示仅展示问题名称、提交时间和处理状态。                                          |
| 派工与排期 | 管理员确认配件计划，选择时间后直接点选当班师傅，本楼可派人员优先显示，也可按需生成评分候选，设置低、中、高或紧急四档优先级。                                |
| 维修与用料 | 师傅记录开工、暂停、恢复和完工。配件不足时可申请追加，管理员批准后预留库存。完工时按实际用量扣减，释放剩余预留。                                            |
| 验收与返工 | 管理员现场验收，通过后关闭工单。需要返工时记录原因，师傅再次维修并提交验收。                                                                                |

寝室报修可以按 5 分钟间隔选择方便上门的时段。公共区域由管理员直接排期。系统按实际维修会话累计工时，关闭工单后更新同类故障的参考时长，历史工单保留原估时。

师傅开工时可填现场预计，完工时可填扣除暂停、包含返工的累计实际分钟。验收通过后，学习样本取实报的 70% 和系统计时的 30% 加权取整，未填则沿用系统计时。现场预计仅作记录。升级已有数据库请先执行 `npm run db:migrate:deploy` 和 `npm run db:generate`。

本机演示可在 `apps/web/.env.development.local` 设置 `VITE_MOBILE_DEMO=true` 后重启开发服务，在窄屏或触控设备点选演示账号登录。仅用于隔离演示数据，常规生产构建不启用。

## 运行版本

软件包版本为 `1.4.0`。[项目仓库](https://github.com/fhzjzbx/DormFix) 保留开发历史。课程复测使用随附的 `DormFix-source.zip`，其中包含独立评分模块、两名学生的附件检查和负载实验。解压后进入包含 `package.json` 的根目录。若使用 Git 工作副本，先确认存在 `scripts/poc-experiments.mjs` 和 `apps/api/src/modules/dispatch/score.ts`，再复测。

## 本地运行

安装 Node.js 22.12 或更高版本、npm 和 Docker Desktop。以下命令适用于 Windows PowerShell，使用 Docker Compose 启动 PostgreSQL 18，前后端直接在本机运行。

### 首次启动（在源码根目录）

```powershell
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

### 隔离库验收与 PoC 复测

Windows 下需安装 PowerShell 7 和 Chrome。数据库连接须指向本机，账号需有建库权限。脚本创建独立的临时数据库，执行四角色业务流程和浏览器交互测试，结束后清理测试库。Chrome 安装在自定义位置时，可通过 `CHROME_PATH` 指定可执行文件。

```powershell
npm.cmd run db:validate
npm.cmd run lint
npm.cmd run format:check
npm.cmd run typecheck
npm.cmd run build
npm.cmd run test:unit
$env:DORMFIX_POC_OUTPUT = "storage/tmp/poc-results.json"
node --import tsx scripts/verify-workflow.mjs
```

仅复测时先执行首次启动中的 `npm.cmd ci`、`npm.cmd run env:sync`、`npm.cmd run db:up`，待数据库健康后运行 `npm.cmd run db:generate`。隔离脚本自行启动随机端口服务，无需另启开发服务器或对原数据库部署迁移。脚本在新建的测试库中自动执行迁移和种子初始化。测试账号只在临时库中创建。请使用上述完整入口，单独运行 PowerShell 子脚本不会准备第二名学生和负载测试账号。

输出文件包含四角色验收摘要、三组双请求响应码、配件计划竞争与顺序对照、库存变化、住宿同步故障恢复及逐请求耗时。需要截图时，在运行前设置 `$env:DORMFIX_EVIDENCE = "1"`，可用 `DORMFIX_EVIDENCE_DIR` 指定输出目录。

- 下面的模拟实验评估原算法及可选排序，师傅反馈权重与直接派工的现场效果需单独评估。
- 估时实验调用业务代码中的指数加权移动平均函数。三组各 100 单，按顺序先预测再更新，以平均绝对误差比较固定值、历史均值和动态估时。
- 派工实验复用服务端评分函数，在相同的 500 组模拟合格候选中比较四套权重。首选变化率衡量排序对权重的敏感程度。
- 负载实验使用 100 个独立测试账号，预热后分别按 10、50、100 人同时提交报修，每档三轮。耗时仅覆盖本机提交接口，登录和图片上传单独处理。

### 核对结果

- 正式复测为 `2C7A8D9F`。20 步四角色流程、数据库集成和 15 项单测各自计数。11 条审计对应主线工单。56 条外部映射与 102 条有效入住是全库计数，其中入住含 100 条临时测试身份记录。
- 新库首单预计 30 分钟，实际 60 分钟，学习结果与后续快照均为 30 分钟。历史库 `1AE65961` 的 38、60、41 分钟对应另一组历史数据。
- 新版子脚本包括 `2CC58660` 的附件权限补测。学生可以读取本人图片，合单后读取另一人的申请或图片返回 404。新增测试只在提供第二个独立身份时执行。
- 三档各 3 轮，合计 480 次计时提交。预热、登录及图片不计入。正式百人档 P95 为 734.20 毫秒。每次重跑生成新编号，延迟与竞争成功方可变化。
- 本地原型使用模拟适配器。审核后撤销、开工后交接、真实校务接口和校园容量评估属于后续工作。

配置模板见 [.env.example](.env.example)。实际环境变量、上传附件和测试截图均保留在本地。

## 报修接口性能对照

提交成功后复用校验数据和事务写入结果生成回执。读取详情时仍按当前授权加载最新记录。优化前后同机交叉测量各 960 次，百人档 P95 从 619.73 降至 493.29 毫秒，吞吐量从每秒 165.84 次升至 210.50 次。该结果针对本机无附件的短时提交。

按上文准备本机 PostgreSQL、依赖和 Prisma Client 后，在项目根目录运行一次当前版本的独立测量。脚本使用随机临时库，校验回执、状态及审计，并记录 10、50、100 人三档各 3 轮的原始耗时。请使用新的输出文件名。

```powershell
$env:DORMFIX_POC_OUTPUT = "request-load-$(Get-Date -Format yyyyMMdd-HHmmss).json"
node --import tsx scripts/benchmark-requests.mjs
Remove-Item Env:DORMFIX_POC_OUTPUT
```
