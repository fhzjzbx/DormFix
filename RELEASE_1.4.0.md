# DormFix 1.4.0 整改交付说明

本版本对评审提出的 P1、P2 和 P3 问题进行了集中整改。

## 替换后必须执行

在 PowerShell 中进入项目根目录：

```powershell
cd D:\DormFix
powershell -ExecutionPolicy Bypass -File .\scripts\apply-v1.4-cleanup.ps1
npm install
node .\scripts\sync-env.mjs
npm run db:up
npm run db:migrate:deploy
npm run db:generate
npm run db:seed
powershell -ExecutionPolicy Bypass -File .\scripts\verify-update-applied.ps1
npm run verify
```

`db:migrate:deploy` 会应用新的单一活动派工约束。不要跳过这一步。

验证通过后启动系统：

```powershell
npm run dev
```

另开一个 PowerShell：

```powershell
cd D:\DormFix
npm run test:final
```

成功标志为 `FINAL E2E PASSED`。新脚本会额外检查四角色权限、重复审核 409 和重复活动派工 409。

## 整改摘要

- `SYSTEM_ADMIN` 使用独立工作台，不能审核报修、派工或验收；外部集成和审计由系统管理员访问。
- 申请审核使用状态条件更新；派工同时使用 version CAS 和 PostgreSQL 部分唯一索引。
- 日负荷按 `BUSINESS_TIME_ZONE` 计算，默认为 `Asia/Shanghai`。
- 会话最后使用时间写入默认节流五分钟；登录增加失败限制；CORS 关闭 credentials。
- 前端页面按 feature 拆分，接口错误显式呈现，登录密码不再预填。
- 删除空骨架和未使用的 shared workspace，补齐架构、API、数据库、测试和 AI 反思文档。
- 增加 ESLint、Prettier、15 项单元测试、数据库集成测试和 GitHub Actions CI。
- 修复附件类型恒真表达式、编号冲突重试、API 端口校验和无住宿记录时的语义不一致。

## 已在交付环境完成的验证

- Prisma Schema 校验与 Client 生成。
- ESLint 与 Prettier。
- API 与 Web TypeScript 类型检查。
- 15/15 单元测试。
- Web 和 API 生产构建。

当前交付环境没有 PostgreSQL/Docker，因此数据库迁移、集成测试和最终 E2E 必须在 `D:\DormFix` 环境中按上述命令复验。
