$ErrorActionPreference = "Stop"
$Base = "http://localhost:3000/api"
$Password = "DormFix123!"

function Fail([string]$Message) {
  Write-Host "FAILED: $Message" -ForegroundColor Red
  exit 1
}

function Assert-True([bool]$Condition, [string]$Message) {
  if (-not $Condition) { Fail $Message }
}

function Login([string]$Email) {
  $body = @{ email = $Email; password = $Password } | ConvertTo-Json
  return Invoke-RestMethod -Method Post -Uri "$Base/auth/login" -ContentType "application/json" -Body $body
}

function Bearer([string]$Token) {
  return @{ Authorization = "Bearer $Token" }
}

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
  return Invoke-RestMethod -Method $Method -Uri $Uri -Headers $Headers -ContentType "application/json" -Body ($Body | ConvertTo-Json -Depth 16)
}

function Expect-HttpStatus([scriptblock]$Action, [int]$Expected, [string]$Label) {
  try {
    & $Action | Out-Null
    Fail "$Label unexpectedly succeeded; expected HTTP $Expected."
  } catch {
    $status = $null
    if ($_.Exception.Response -and $_.Exception.Response.StatusCode) {
      try { $status = [int]$_.Exception.Response.StatusCode } catch {}
    }
    if ($status -ne $Expected) {
      Fail "$Label returned HTTP $status instead of $Expected."
    }
  }
}

Write-Host "[1/14] Health check and login" -ForegroundColor Cyan
$health = Invoke-RestMethod -Uri "$Base/health"
Assert-True ($health.status -eq "ok") "Health check failed."
$student = Login "student1@dormfix.local"
$admin = Login "admin1@dormfix.local"
$systemAdmin = Login "system.admin@dormfix.local"
$StudentHeaders = Bearer $student.accessToken
$AdminHeaders = Bearer $admin.accessToken
$SystemAdminHeaders = Bearer $systemAdmin.accessToken

Write-Host "[2/14] Load reference data" -ForegroundColor Cyan
$context = Invoke-DormFixJson -Method GET -Uri "$Base/reference/student-form" -Headers $StudentHeaders
$roomId = $context.occupancy.room.id
$electricalCategory = $context.categories | Where-Object { $_.code -eq "ELECTRICAL" } | Select-Object -First 1
$lightType = $electricalCategory.repairTypes | Where-Object { $_.code -eq "ELECTRICAL_LIGHT_FAILURE" } | Select-Object -First 1
$parts = Invoke-DormFixJson -Method GET -Uri "$Base/reference/parts" -Headers $AdminHeaders
$ledPart = $parts.parts | Where-Object { $_.code -eq "PART-LED-9W" } | Select-Object -First 1
Assert-True ($null -ne $lightType -and $null -ne $ledPart) "Required reference data is missing."

Write-Host "[3/14] Create and accept a maintenance request" -ForegroundColor Cyan
$preferredStart = [DateTime]::UtcNow.Date.AddDays(1).AddHours(8)
$preferredEnd = $preferredStart.AddHours(4)
$createdRequest = Invoke-DormFixJson -Method POST -Uri "$Base/requests" -Headers $StudentHeaders -Body @{
  roomId = $roomId
  categoryId = $electricalCategory.id
  repairTypeId = $lightType.id
  title = "Step 9 operations notification test"
  description = "Create a deliberately late schedule to exercise operational exception alerts."
  reportedUrgency = "MEDIUM"
  preferredStartAt = $preferredStart.ToString("o")
  preferredEndAt = $preferredEnd.ToString("o")
}
$requestId = $createdRequest.request.id
$reviewed = Invoke-DormFixJson -Method PATCH -Uri "$Base/admin/requests/$requestId/review" -Headers $AdminHeaders -Body @{
  decision = "ACCEPT"
  repairTypeId = $lightType.id
  reason = "Step 9 test accepted."
}
Assert-True ($reviewed.request.status -eq "ACCEPTED") "Request acceptance failed."

Write-Host "[4/14] Create WorkOrder" -ForegroundColor Cyan
$createdWO = Invoke-DormFixJson -Method POST -Uri "$Base/admin/work-orders" -Headers $AdminHeaders -Body @{
  requestIds = @($requestId)
  priority = "MEDIUM"
  title = "Step 9 late-schedule operations test"
  description = "Schedule after target completion to create an operational exception."
  planNotes = "Step 9 test."
  parts = @(@{
    partId = $ledPart.id
    quantityRequired = 1
    required = $true
  })
}
$workOrderId = $createdWO.workOrder.id
$target = [DateTime]$createdWO.workOrder.targetCompletionAt
Write-Host "Target completion: $($target.ToString('o'))"

Write-Host "[5/14] Schedule after the target completion" -ForegroundColor Cyan
$desiredStart = [DateTime]::UtcNow.Date.AddDays(4).AddHours(9)
if ($desiredStart -le $target) { $desiredStart = $target.Date.AddDays(1).AddHours(9) }
$recommendation = Invoke-DormFixJson -Method POST -Uri "$Base/admin/work-orders/$workOrderId/dispatch/recommendations" -Headers $AdminHeaders -Body @{
  desiredStartAt = $desiredStart.ToString("o")
}
$selected = $recommendation.candidates | Where-Object { $_.eligible -eq $true } | Select-Object -First 1
Assert-True ($null -ne $selected) "No eligible dispatch candidate. Run the Step 7 CALENDAR sync again if needed."
$assigned = Invoke-DormFixJson -Method POST -Uri "$Base/admin/work-orders/$workOrderId/dispatch/assignments" -Headers $AdminHeaders -Body @{
  workerProfileId = $selected.workerProfileId
  scheduledStartAt = $desiredStart.ToString("o")
  notes = "Step 9 intentionally late schedule."
}
Assert-True ($assigned.workOrder.status -eq "SCHEDULED") "WorkOrder was not scheduled."
Assert-True ([DateTime]$assigned.workOrder.repairPlan.scheduledEndAt -gt $target) "Test schedule is not later than target completion."

Write-Host "[6/14] Student notification center contains workflow notifications" -ForegroundColor Cyan
$studentNotifications = Invoke-DormFixJson -Method GET -Uri "$Base/notifications?limit=100" -Headers $StudentHeaders
Assert-True ($studentNotifications.total -gt 0) "Student notification center is empty."
Assert-True ($studentNotifications.unreadCount -gt 0) "Student should have unread notifications."
$firstNotification = $studentNotifications.items | Select-Object -First 1

Write-Host "[7/14] Mark one notification and then all notifications as read" -ForegroundColor Cyan
$readOne = Invoke-DormFixJson -Method PATCH -Uri "$Base/notifications/$($firstNotification.id)/read" -Headers $StudentHeaders
Assert-True ($null -ne $readOne.notification.readAt) "Single notification was not marked read."
$readAll = Invoke-DormFixJson -Method POST -Uri "$Base/notifications/read-all" -Headers $StudentHeaders -Body @{}
$countAfterRead = Invoke-DormFixJson -Method GET -Uri "$Base/notifications/unread-count" -Headers $StudentHeaders
Assert-True ($countAfterRead.unreadCount -eq 0) "read-all did not clear unread notifications."

Write-Host "[8/14] Operational exception view detects schedule-after-target" -ForegroundColor Cyan
$exceptions = Invoke-DormFixJson -Method GET -Uri "$Base/admin/operations/exceptions" -Headers $AdminHeaders
$lateIssue = $exceptions.issues | Where-Object { $_.workOrderId -eq $workOrderId -and $_.type -eq "SCHEDULE_AFTER_TARGET" } | Select-Object -First 1
Assert-True ($null -ne $lateIssue) "Expected SCHEDULE_AFTER_TARGET issue was not detected."

Write-Host "[9/14] First operational scan persists alerts" -ForegroundColor Cyan
$scan1 = Invoke-DormFixJson -Method POST -Uri "$Base/admin/operations/scan" -Headers $AdminHeaders -Body @{}
Assert-True ($scan1.createdAlerts -ge 1) "First scan did not create any operational alert."

Write-Host "[10/14] Repeated scan is idempotent" -ForegroundColor Cyan
$scan2 = Invoke-DormFixJson -Method POST -Uri "$Base/admin/operations/scan" -Headers $AdminHeaders -Body @{}
Assert-True ($scan2.skippedExistingAlerts -ge 1) "Repeated scan did not recognize an existing alert."

Write-Host "[11/14] Administrator received SYSTEM notification" -ForegroundColor Cyan
$adminNotifications = Invoke-DormFixJson -Method GET -Uri "$Base/notifications?type=SYSTEM&limit=100" -Headers $AdminHeaders
$opsNotification = $adminNotifications.items | Where-Object { $_.route -eq "/admin/work-orders/$workOrderId" } | Select-Object -First 1
Assert-True ($null -ne $opsNotification) "Administrator did not receive the operational SYSTEM notification."

Write-Host "[12/14] Audit query contains operational alert event" -ForegroundColor Cyan
$audit = Invoke-DormFixJson -Method GET -Uri "$Base/admin/audit-events?action=OPERATIONAL_ALERT_GENERATED&entityId=$workOrderId&limit=100" -Headers $SystemAdminHeaders
Assert-True ($audit.total -ge 1) "Operational alert audit event is missing."
$event = $audit.items | Select-Object -First 1
$eventDetail = Invoke-DormFixJson -Method GET -Uri "$Base/admin/audit-events/$($event.id)" -Headers $SystemAdminHeaders
Assert-True ($eventDetail.event.entityId -eq $workOrderId) "Audit-event detail returned the wrong entity."

Write-Host "[13/14] Student is blocked from admin operations and audit APIs" -ForegroundColor Cyan
Expect-HttpStatus { Invoke-RestMethod -Uri "$Base/admin/operations/exceptions" -Headers $StudentHeaders } 403 "Student operations API"
Expect-HttpStatus { Invoke-RestMethod -Uri "$Base/admin/audit-events" -Headers $StudentHeaders } 403 "Student audit API"

Write-Host "[14/14] Final summary" -ForegroundColor Cyan
Write-Host "WorkOrder: $($assigned.workOrder.workOrderNo)"
Write-Host "Target: $($target.ToString('o'))"
Write-Host "Scheduled end: $($assigned.workOrder.repairPlan.scheduledEndAt)"
Write-Host "Operational issues found: $($exceptions.issues.Count)"
Write-Host "First scan created alerts: $($scan1.createdAlerts)"
Write-Host "Second scan skipped existing alerts: $($scan2.skippedExistingAlerts)"
Write-Host "Audit events for this test WorkOrder: $($audit.total)"

Write-Host ""
Write-Host "STEP 9 PASSED" -ForegroundColor Green
Write-Host "notification center -> read state -> operational exception scan -> idempotent alerting -> audit query completed successfully."
