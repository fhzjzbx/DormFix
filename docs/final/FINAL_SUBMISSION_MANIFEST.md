# DormFix 1.4.0 最终提交包清单

## 包内应包含

- `apps/` 前端和 API 源码。
- `prisma/` Schema 与非破坏性迁移。
- `scripts/` 验证、启动和最终 E2E 脚本。
- `docs/` 架构、API、数据库、测试、AI 反思、答辩和手工验收材料。
- `package.json`、`package-lock.json`、`docker-compose.yml`、`.env.example`。
- `README.md`、`RELEASE_1.4.0.md` 和变更记录。

## 明确排除

- `.env` 和任何真实密钥。
- `node_modules/`。
- `dist/`、coverage 和 Prisma 生成文件。
- 运行时附件、临时文件和数据库数据卷。
- 现场浏览器截图与终端输出，除非它们已经由 Windows 验收人员真实采集并复核。

## 基线证据

- `npm run verify` 已在交接状态中确认通过。
- `npm run test:final` 已在 Windows 基线中确认 `FINAL E2E PASSED`。
- 当前 Run ID 为 `1AE65961`。
- 浏览器手工验收记录和截图索引已准备，现场采集后再将真实证据加入包内。
