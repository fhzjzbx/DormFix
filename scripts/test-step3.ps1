$ErrorActionPreference = "Stop"

$BaseUrl = "http://localhost:3000/api"
$Password = "DormFix123!"

function Invoke-DormFixJson {
    param(
        [Parameter(Mandatory=$true)][string]$Method,
        [Parameter(Mandatory=$true)][string]$Uri,
        [Parameter(Mandatory=$true)][hashtable]$Headers,
        $Body = $null
    )

    if ($null -eq $Body) {
        return Invoke-RestMethod -Method $Method -Uri $Uri -Headers $Headers
    }

    $Json = $Body | ConvertTo-Json -Depth 12
    return Invoke-RestMethod -Method $Method -Uri $Uri -Headers $Headers -ContentType "application/json" -Body $Json
}

function Login-Headers([string]$Email) {
    $session = Invoke-RestMethod -Method POST -Uri "$BaseUrl/auth/login" -ContentType "application/json" -Body (@{ email = $Email; password = $Password } | ConvertTo-Json)
    return @{ Authorization = "Bearer $($session.accessToken)" }
}

$StudentHeaders = Login-Headers "student1@dormfix.local"
$AdminHeaders = Login-Headers "admin1@dormfix.local"

Write-Host "`n[1/7] Health check" -ForegroundColor Cyan
$health = Invoke-RestMethod -Method GET -Uri "$BaseUrl/health"
$health | ConvertTo-Json -Depth 6
if ($health.status -ne "ok") { throw "API or database health check failed." }

Write-Host "`n[2/7] Load student form context" -ForegroundColor Cyan
$context = Invoke-DormFixJson -Method GET -Uri "$BaseUrl/reference/student-form" -Headers $StudentHeaders
$roomId = $context.occupancy.room.id
$electricalCategory = $context.categories | Where-Object { $_.code -eq "ELECTRICAL" } | Select-Object -First 1
$lightType = $electricalCategory.repairTypes | Where-Object { $_.code -eq "ELECTRICAL_LIGHT_FAILURE" } | Select-Object -First 1

if (-not $roomId -or -not $electricalCategory -or -not $lightType) {
    throw "Seed data is incomplete. Re-run npm run db:seed."
}

Write-Host "Student room: $($context.occupancy.room.dormitory.name) $($context.occupancy.room.roomNumber)"
Write-Host "Repair type: $($lightType.name), estimate=$($lightType.estimatedDurationMinutes) min"

Write-Host "`n[3/7] Student creates a maintenance request" -ForegroundColor Cyan
$tomorrow = (Get-Date).AddDays(1).Date
$createRequestBody = @{
    roomId = $roomId
    categoryId = $electricalCategory.id
    repairTypeId = $lightType.id
    title = "Step 3 测试：宿舍灯不亮"
    description = "房间主灯无法正常打开，用于验证 DormFix 第三阶段核心业务链。"
    reportedUrgency = "MEDIUM"
    preferredStartAt = $tomorrow.AddHours(18).ToUniversalTime().ToString("o")
    preferredEndAt = $tomorrow.AddHours(21).ToUniversalTime().ToString("o")
}
$createdRequest = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/requests" -Headers $StudentHeaders -Body $createRequestBody
$requestId = $createdRequest.request.id
Write-Host "Created request: $($createdRequest.request.requestNo) [$requestId]"
if ($createdRequest.request.status -ne "SUBMITTED") { throw "Request should start in SUBMITTED status." }

Write-Host "`n[4/7] Administrator reviews and accepts the request" -ForegroundColor Cyan
$reviewBody = @{
    decision = "ACCEPT"
    repairTypeId = $lightType.id
    reason = "分类与位置确认，进入维修计划。"
}
$reviewed = Invoke-DormFixJson -Method PATCH -Uri "$BaseUrl/admin/requests/$requestId/review" -Headers $AdminHeaders -Body $reviewBody
Write-Host "Reviewed status: $($reviewed.request.status)"
if ($reviewed.request.status -ne "ACCEPTED") { throw "Request should be ACCEPTED after review." }

Write-Host "`n[5/7] Load parts catalog" -ForegroundColor Cyan
$partCatalog = Invoke-DormFixJson -Method GET -Uri "$BaseUrl/reference/parts" -Headers $AdminHeaders
$ledPart = $partCatalog.parts | Where-Object { $_.code -eq "PART-LED-9W" } | Select-Object -First 1
if (-not $ledPart) { throw "LED test part is missing. Re-run npm run db:seed." }
Write-Host "LED stock available: $($ledPart.quantityAvailable)"

Write-Host "`n[6/7] Create WorkOrder and automatically generate RepairPlan" -ForegroundColor Cyan
$workOrderBody = @{
    requestIds = @($requestId)
    priority = "MEDIUM"
    title = "Step 3 测试：301室灯具维修"
    description = "检查灯具、电源并在必要时更换 LED 灯泡。"
    planNotes = "第三阶段自动生成维修计划测试。"
    parts = @(
        @{
            partId = $ledPart.id
            quantityRequired = 1
            required = $true
            notes = "如确认灯泡损坏则更换。"
        }
    )
}
$createdWorkOrder = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/admin/work-orders" -Headers $AdminHeaders -Body $workOrderBody
$workOrderId = $createdWorkOrder.workOrder.id
Write-Host "Created WorkOrder: $($createdWorkOrder.workOrder.workOrderNo) [$workOrderId]"
Write-Host "Estimated duration: $($createdWorkOrder.workOrder.estimatedDurationMinutes) min"
Write-Host "Scheduled duration: $($createdWorkOrder.workOrder.scheduledDurationMinutes) min"
Write-Host "Parts ready: $($createdWorkOrder.workOrder.repairPlan.partsReady)"
Write-Host "Skills ready: $($createdWorkOrder.workOrder.repairPlan.skillsReady)"

if (-not $createdWorkOrder.workOrder.repairPlan) { throw "RepairPlan was not created." }
if ($createdWorkOrder.workOrder.requestLinks.Count -lt 1) { throw "MaintenanceRequest was not linked." }
if ($createdWorkOrder.workOrder.estimatedDurationMinutes -ne 30) {
    throw "Seeded light repair should currently estimate 30 minutes."
}

Write-Host "`n[7/7] Read WorkOrder detail" -ForegroundColor Cyan
$detail = Invoke-DormFixJson -Method GET -Uri "$BaseUrl/admin/work-orders/$workOrderId" -Headers $AdminHeaders
$detail.workOrder | ConvertTo-Json -Depth 12

Write-Host "`nSTEP 3 PASSED" -ForegroundColor Green
Write-Host "Student request -> admin review -> WorkOrder -> RepairPlan completed successfully."
