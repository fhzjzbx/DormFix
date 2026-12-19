# DormFix API 规范

## 1. 基本约定

开发环境基础地址为 `http://localhost:3000/api`。除健康检查、登录和刷新接口外，业务接口均要求有效的 Bearer Token。

```http
Authorization: Bearer <access-token>
Content-Type: application/json
```

时间字段使用 ISO 8601 字符串。资源 ID 使用数据库生成的字符串 ID。列表接口和详情接口返回 JSON，附件下载接口返回对应图片的二进制内容。

## 2. 角色

| 角色值               | 说明                         |
| -------------------- | ---------------------------- |
| `STUDENT`            | 学生住户                     |
| `HOUSING_ADMIN`      | 宿舍管理员                   |
| `MAINTENANCE_WORKER` | 维修人员                     |
| `SYSTEM_ADMIN`       | 系统管理员，可访问管理员功能 |

本文的“管理员”表示 `HOUSING_ADMIN` 或 `SYSTEM_ADMIN`。

## 3. 响应与错误

成功响应根据操作返回对象、列表或 204 空响应。业务错误采用统一 JSON 结构。

```json
{
  "error": "ERROR_CODE",
  "message": "Human-readable message.",
  "details": null
}
```

常用 HTTP 状态如下。

| 状态 | 含义                         |
| ---- | ---------------------------- |
| 200  | 查询或更新成功               |
| 201  | 资源创建成功                 |
| 204  | 操作成功且没有响应体         |
| 400  | 请求字段或业务前置条件无效   |
| 401  | 未登录、令牌无效或会话已撤销 |
| 403  | 角色或对象级权限不足         |
| 404  | 资源或路由不存在             |
| 409  | 状态冲突、并发冲突或资源冲突 |
| 500  | 未处理的服务器错误           |

## 4. 健康检查

### `GET /health`

无需认证。返回 API 状态和数据库连通性。只有整体 `status` 为 `ok` 且数据库状态为 `connected` 时，系统才具备完整运行条件。

## 5. 认证

### `POST /auth/login`

无需认证。使用邮箱和密码创建数据库会话。

```json
{
  "email": "student1@dormfix.local",
  "password": "DormFix123!"
}
```

成功响应包含当前用户、`accessToken` 和 `refreshToken`。邮箱最大长度为 320，密码最大长度为 256。

### `POST /auth/refresh`

无需访问令牌，提交当前刷新令牌。

```json
{
  "refreshToken": "<refresh-token>"
}
```

成功后返回一组新的访问令牌和刷新令牌，旧令牌立即失效。重复使用已经轮换的刷新令牌会触发会话安全处理。

### `GET /auth/me`

需要登录。返回当前会话对应的用户信息。

### `POST /auth/logout`

需要登录。撤销当前会话。

### `POST /auth/logout-all`

需要登录。撤销当前用户的全部会话。

## 6. 参考数据

### `GET /reference/student-form`

角色为学生。返回当前住宿位置、可选公共区域、维修类别和维修类型，用于新建报修表单。

### `GET /reference/parts`

角色为管理员。返回可用于维修计划的配件目录。

## 7. 学生报修

### `POST /requests`

角色为学生。创建一条独立报修申请。`roomId` 和 `publicAreaId` 必须且只能提供一个。

```json
{
  "publicAreaId": "<public-area-id>",
  "categoryId": "<category-id>",
  "repairTypeId": "<repair-type-id>",
  "title": "走廊照明故障",
  "description": "三楼东侧走廊灯无法点亮",
  "reportedUrgency": "MEDIUM",
  "preferredStartAt": "2026-12-16T09:00:00.000Z",
  "preferredEndAt": "2026-12-16T12:00:00.000Z"
}
```

`repairTypeId` 和期望时间可以省略。`reportedUrgency` 省略时使用 `MEDIUM`。结束时间必须晚于开始时间。

### `GET /requests/mine`

角色为学生。返回当前学生提交的报修申请。

### `GET /requests/:id`

角色为学生。返回一条允许当前学生访问的报修详情。私人房间数据会核对申请所有权和当前住宿关系。

### `GET /requests/duplicate-candidates`

角色为学生。查询公共区域的潜在重复报修。

| 查询参数       | 必填 | 说明        |
| -------------- | ---- | ----------- |
| `publicAreaId` | 是   | 公共区域 ID |
| `repairTypeId` | 是   | 维修类型 ID |

接口只返回有限的候选信息。学生仍会创建独立申请，是否合并到同一工单由管理员决定。

## 8. 附件

### `POST /attachments/request/:requestId`

需要登录并通过该报修申请的对象级权限检查。当前只接受 PNG、JPEG 和 WebP 图片，文件通过 Base64 JSON 上传。

```json
{
  "originalName": "corridor-light.jpg",
  "mimeType": "image/jpeg",
  "base64Data": "<base64-image-data>",
  "kind": "REQUEST_EVIDENCE"
}
```

文件名不能为空且最长 180 个字符。当前实际使用的附件类型为 `REQUEST_EVIDENCE`。

### `GET /attachments/:id`

需要登录和对象级权限。成功后返回图片二进制内容及对应 MIME 类型。

## 9. 管理员审核

### `GET /admin/requests`

角色为管理员。返回报修列表。可使用 `status` 查询参数按 `MaintenanceRequestStatus` 过滤。

### `PATCH /admin/requests/:id/review`

角色为管理员。接受或拒绝处于可审核状态的申请。

接受申请时可以确认维修类型。

```json
{
  "decision": "ACCEPT",
  "repairTypeId": "<repair-type-id>",
  "reason": "信息完整"
}
```

拒绝申请时必须填写原因。

```json
{
  "decision": "REJECT",
  "reason": "位置描述不足，请补充具体房间"
}
```

## 10. 工单与维修计划

### `GET /admin/work-orders`

角色为管理员。返回工单列表。

### `POST /admin/work-orders`

角色为管理员。使用一条或多条已经接受的申请创建工单。关联申请必须满足代码规定的位置与维修类型一致性要求。

```json
{
  "requestIds": ["<request-id-1>", "<request-id-2>"],
  "priority": "MEDIUM",
  "title": "三楼走廊照明维修",
  "description": "处理同一区域的照明故障",
  "planNotes": "先检查灯具和线路",
  "parts": [
    {
      "partId": "<part-id>",
      "quantityRequired": 1,
      "required": true,
      "notes": "备用 LED 灯"
    }
  ]
}
```

`requestIds` 至少包含一项且不能重复。配件数量必须为正整数，同一种配件不能重复出现。

### `GET /admin/work-orders/:id`

角色为管理员。返回工单、关联申请、维修计划、技能、配件、派工、执行记录和验收信息。

### `PUT /admin/work-orders/:id/plan/parts`

角色为管理员。在允许的工单状态下替换完整配件计划。

```json
{
  "parts": [
    {
      "partId": "<part-id>",
      "quantityRequired": 2,
      "required": true,
      "notes": "现场更换"
    }
  ]
}
```

## 11. 派工

### `POST /admin/work-orders/:id/dispatch/recommendations`

角色为管理员。根据期望开始时间生成候选人及评分快照。

```json
{
  "desiredStartAt": "2026-12-16T09:00:00.000Z"
}
```

### `GET /admin/work-orders/:id/dispatch/recommendations/latest`

角色为管理员。返回该工单最近一次推荐运行及候选明细。

### `POST /admin/work-orders/:id/dispatch/assignments`

角色为管理员。确认维修人员和开始时间。系统会重新检查技能、排班冲突和配件等硬性条件，并根据计划时长计算结束时间。

```json
{
  "workerProfileId": "<worker-profile-id>",
  "scheduledStartAt": "2026-12-16T09:00:00.000Z",
  "notes": "请先联系宿舍管理员进入现场"
}
```

## 12. 维修人员任务与执行

### `GET /worker/tasks`

角色为维修人员。返回分配给当前用户的任务。`includeCompleted=true` 时包含已完成任务。

### `GET /worker/tasks/:id/execution`

角色为维修人员，并要求当前用户拥有该任务的有效派工关系。返回执行状态、维修记录、配件计划和消耗记录。

### `POST /worker/tasks/:id/execution/start`

开始维修。`startedAt` 和 `workDescription` 均可省略。

```json
{
  "startedAt": "2026-12-16T09:05:00.000Z",
  "workDescription": "开始检查灯具"
}
```

### `POST /worker/tasks/:id/execution/pause`

暂停当前维修会话。`reason` 必填，`endedAt` 和 `workDescription` 可省略。

### `POST /worker/tasks/:id/execution/resume`

恢复维修并开始新的有效维修会话。请求字段与 start 相同。

### `POST /worker/tasks/:id/execution/waiting-parts`

结束当前维修会话并将任务设为等待配件。`reason` 必填。

### `POST /worker/tasks/:id/execution/complete`

结束当前会话、记录配件消耗并报告完成。`workDescription` 必填，配件数量必须为正整数。

```json
{
  "endedAt": "2026-12-16T10:00:00.000Z",
  "workDescription": "更换灯具并完成通电测试",
  "consumptions": [
    {
      "partId": "<part-id>",
      "quantity": 1
    }
  ]
}
```

维修人员报告完成后，工单进入 `COMPLETED`，不会直接关闭。

## 13. 管理员验收

### `GET /admin/work-orders/:id/verification`

角色为管理员。返回验收所需的工单、执行和历史信息。

### `POST /admin/work-orders/:id/verification`

角色为管理员。`result` 只能是 `PASSED` 或 `FAILED`。失败时必须填写 `notes`。

```json
{
  "result": "FAILED",
  "notes": "灯具仍有闪烁，需要重新检查接线",
  "verifiedAt": "2026-12-16T10:20:00.000Z"
}
```

失败会将工单送回维修流程。通过会关闭工单、完成有效派工，并允许该工单更新维修时长档案。

## 14. 外部系统同步

以下接口角色均为管理员。

| 方法与路径                              | 说明                   |
| --------------------------------------- | ---------------------- |
| `GET /admin/integrations/overview`      | 返回同步概况和映射数量 |
| `GET /admin/integrations/jobs`          | 返回同步任务列表       |
| `GET /admin/integrations/jobs/:jobId`   | 返回任务及同步日志详情 |
| `POST /admin/integrations/:system/sync` | 触发指定系统同步       |

`:system` 支持 `HOUSING`、`STAFF`、`CALENDAR` 和 `INVENTORY`。课程原型调用本地 Mock Adapter。

## 15. 通知

通知接口允许所有已登录角色访问，只返回当前用户的通知。

### `GET /notifications`

| 查询参数     | 默认值 | 说明                      |
| ------------ | ------ | ------------------------- |
| `page`       | 1      | 正整数，最大 100000       |
| `limit`      | 20     | 每页数量，最大 100        |
| `unreadOnly` | false  | `true` 或 `false`         |
| `type`       | 无     | 有效的 `NotificationType` |

### `GET /notifications/unread-count`

返回当前用户的未读通知数量。

### `PATCH /notifications/:notificationId/read`

将当前用户的一条通知标为已读。

### `POST /notifications/read-all`

将当前用户的全部通知标为已读。

## 16. 运营异常与审计

以下接口角色均为管理员。

| 方法与路径                              | 说明                         |
| --------------------------------------- | ---------------------------- |
| `GET /admin/operations/exceptions`      | 计算并返回当前运营异常       |
| `POST /admin/operations/scan`           | 扫描异常并幂等创建告警和通知 |
| `GET /admin/audit-events`               | 分页查询审计事件             |
| `GET /admin/audit-events/:auditEventId` | 查询一条审计事件详情         |

审计列表支持 `page`、`limit`、`action`、`entityType`、`entityId` 和 `actorId`。默认每页 30 条，最大 100 条。

## 17. 统计

### `GET /admin/analytics/summary`

角色为管理员。返回报修与工单数量、类别分布、实际维修时长、估计误差和维修时长档案摘要。

## 18. Navi

### `GET /navi/capabilities`

需要登录。返回当前角色允许使用的导航能力和路由白名单。

### `POST /navi/resolve`

需要登录。识别用户问题并返回当前角色允许的导航建议。

```json
{
  "question": "我想提交宿舍报修",
  "currentRoute": "/student/dashboard"
}
```

`question` 长度为 1 到 500 个字符，`currentRoute` 最长 200 个字符。Navi 没有业务写入工具，不能创建报修、派工、修改状态或关闭工单。

## 19. 接口清单来源

本规范依据 `apps/api/src/app.ts`、各模块 routes 文件、schema 或 controller 输入解析代码整理。简明清单见 `docs/api/API_OVERVIEW.md`。若接口实现发生变化，应同步更新两份文档，并以路由和输入校验代码作为最终核对依据。
