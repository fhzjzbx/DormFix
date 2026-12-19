# 全角色中文与可读性修正

## 修正内容

- 补充 FINAL E2E 共享问题、未来估时、公共区域问题、维修执行和派工测试标题的中文显示。
- 补充 FINAL E2E 测试描述的中文显示。
- 放大学生报修列表、管理员工单列表、维修人员工单列表、同步任务、审计列表、统计说明和状态时间线文字。
- 保持工单编号、Run ID、DormFix、Navi、AI、邮箱和 API 内部代码作为技术标识。

## Windows 放置位置

- `D:\DormFix\apps\web\src\features\shared\page-ui.tsx`
- `D:\DormFix\apps\web\src\styles\global.css`

## 验证

- Web TypeScript 类型检查通过。
- Web 生产构建通过。
- 覆盖后重启 `npm run dev` 并按 `Ctrl + Shift + R` 刷新浏览器。
