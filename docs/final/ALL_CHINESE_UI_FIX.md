# 全局中文显示修正

## 用途

统一将前端页面中的英文装饰标题、外部系统名称、同步状态、统计字段、审计动作、实体类型、工单状态和时间线原因转换为中文显示。

## 覆盖范围

- 系统管理员外部同步、统计和审计页面
- 宿舍管理员异常、工单和验收页面
- 学生报修列表和详情页面
- 维修人员任务、历史和详情页面
- 通知中心、Navi 和共享状态组件

## Windows 文件位置

- `D:\DormFix\apps\web\src\features\shared\page-ui.tsx`
- `D:\DormFix\apps\web\src\features\system-admin\SystemPages.tsx`
- `D:\DormFix\apps\web\src\features\student-requests\StudentPages.tsx`
- `D:\DormFix\apps\web\src\features\admin-requests\AdminBusinessPages.tsx`

## 保留内容

DormFix、Navi、AI、工单编号、Run ID、邮箱和 API 内部代码属于产品名称、业务编号或技术标识，继续保留原文。数据库中的枚举和审计代码不修改，只有前端显示文本转换为中文。

## 验证

- Web TypeScript 类型检查通过。
- Web 生产构建通过。
- 覆盖后重启 `npm run dev`，浏览器使用 `Ctrl + Shift + R` 刷新。
