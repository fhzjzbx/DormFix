# DormFix 1.4.0 截图与测试证据索引

截图应在 `D:\DormFix` 的浏览器手工验收中采集，统一保存到本目录的 `evidence/` 子目录。截图不要包含浏览器密码管理器、`.env` 内容或其他无关个人信息。

## 文件命名

使用 `NN-short-description.png`，其中 `NN` 与手工验收记录中的编号一致。建议使用浏览器 1440×900 左右的桌面窗口，确保页面标题、状态、按钮和关键数据同时可见。

## 必须证据

| 文件 | 证明内容 |
| --- | --- |
| `01-student-dashboard.png` | 学生角色登录、学生导航和报修统计 |
| `02-student-request-form.png` | 新建报修、表单上下文和附件选择 |
| `03-student-duplicate-hint.png` | 重复报修候选提示与独立提交 |
| `05-admin-dashboard.png` | 宿舍管理员业务工作台 |
| `07-admin-dispatch.png` | 可解释派工建议与确认结果 |
| `09-worker-execution.png` | 维修开始、暂停/恢复和报告完成 |
| `10-admin-failed-verification.png` | 失败验收与返工状态 |
| `11-closed-work-order.png` | 通过验收后的关闭工单和时长结果 |
| `12-system-dashboard.png` | 系统管理员独立工作台和权限隔离 |
| `13-system-integrations-analytics.png` | 外部同步和统计页面 |
| `14-system-audit.png` | 审计日志和通知 |
| `15-navi.png` | Navi 角色白名单导航建议 |
| `16-route-guard.png` | 直接访问其他角色 URL 的重定向 |
| `17-final-e2e-output.png` | Windows 终端显示 `FINAL E2E PASSED` 和 Run ID `57E1B958` |

## 文字证据

除截图外，归档以下文本输出：

- `verify-output.txt`，保存 `npm run verify` 的完整输出。
- `final-preflight-output.txt`，保存 `npm run final:preflight` 的完整输出。
- `final-e2e-output.txt`，保存本次基线对应的 `npm run test:final` 输出，结尾必须为 `FINAL E2E PASSED`。

当前工作区未包含上述 Windows 终端输出或浏览器截图，不能用空白文件代替真实证据。
