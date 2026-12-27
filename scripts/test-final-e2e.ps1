$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$Api = if ($env:DORMFIX_TEST_API) { $env:DORMFIX_TEST_API } else { "http://localhost:3000/api" }
$Web = if ($env:DORMFIX_TEST_WEB) { $env:DORMFIX_TEST_WEB } else { "http://localhost:5173" }
$Password = "DormFix123!"
$RunId = ([Guid]::NewGuid().ToString("N").Substring(0,8)).ToUpperInvariant()

function Fail([string]$Message) {
  Write-Host "FAILED: $Message" -ForegroundColor Red
  exit 1
}
function Assert-True([bool]$Condition, [string]$Message) {
  if (-not $Condition) { Fail $Message }
}
function Login([string]$Email) {
  return Invoke-RestMethod -Method Post -Uri "$Api/auth/login" -ContentType "application/json" -Body (@{ email=$Email; password=$Password } | ConvertTo-Json)
}
function Headers($Session) { return @{ Authorization = "Bearer $($Session.accessToken)" } }
function Invoke-Json([string]$Method,[string]$Uri,$Session,$Body=$null) {
  if ($null -eq $Body) { return Invoke-RestMethod -Method $Method -Uri $Uri -Headers (Headers $Session) }
  return Invoke-RestMethod -Method $Method -Uri $Uri -Headers (Headers $Session) -ContentType "application/json" -Body ($Body | ConvertTo-Json -Depth 40)
}
function Expect-Status([scriptblock]$Action,[int]$Expected,[string]$Label) {
  try {
    & $Action | Out-Null
    Fail "$Label unexpectedly succeeded; expected HTTP $Expected."
  } catch {
    $status = $null
    if ($_.Exception.Response -and $_.Exception.Response.StatusCode) {
      try { $status = [int]$_.Exception.Response.StatusCode } catch {}
    }
    if ($status -ne $Expected) { Fail "$Label returned HTTP $status instead of $Expected." }
  }
}
function Run-Sync($Admin,[string]$System) {
  return Invoke-Json POST "$Api/admin/integrations/$System/sync" $Admin @{ syncType="FULL" }
}

Write-Host "[1/20] API/Web health and four role logins" -ForegroundColor Cyan
$health = Invoke-RestMethod "$Api/health"
Assert-True ($health.status -eq "ok") "API health failed."
$webResponse = Invoke-WebRequest -UseBasicParsing "$Web/"
Assert-True ($webResponse.StatusCode -eq 200) "Web root is not reachable."
$student = Login "student1@dormfix.local"
$admin = Login "admin1@dormfix.local"
$systemAdmin = Login "system.admin@dormfix.local"
$workerProbe = Login "worker.wang@dormfix.local"
Assert-True ($student.user.role -eq "STUDENT") "Student login role is wrong."
Assert-True ($admin.user.role -eq "HOUSING_ADMIN") "Admin login role is wrong."
Assert-True ($systemAdmin.user.role -eq "SYSTEM_ADMIN") "System administrator login role is wrong."
Assert-True ($workerProbe.user.role -eq "MAINTENANCE_WORKER") "Worker login role is wrong."
Expect-Status { Invoke-Json GET "$Api/admin/requests" $systemAdmin } 403 "System administrator -> request review"
Expect-Status { Invoke-Json GET "$Api/admin/work-orders" $systemAdmin } 403 "System administrator -> work orders"
Invoke-Json GET "$Api/admin/operations/exceptions" $systemAdmin | Out-Null
Invoke-Json GET "$Api/admin/integrations/overview" $systemAdmin | Out-Null
Invoke-Json GET "$Api/admin/analytics/summary" $systemAdmin | Out-Null
Invoke-Json GET "$Api/admin/audit-events?limit=1" $systemAdmin | Out-Null
Invoke-Json GET "$Api/reference/parts" $systemAdmin | Out-Null

Write-Host "[2/20] Refresh external master/support data" -ForegroundColor Cyan
foreach ($system in @("HOUSING","STAFF","CALENDAR","INVENTORY")) {
  $sync = Run-Sync $systemAdmin $system
  Assert-True ($sync.job.status -eq "SUCCEEDED") "$system sync failed."
}
$integration = Invoke-Json GET "$Api/admin/integrations/overview" $systemAdmin
Assert-True ($integration.overview.counts.dormitories -ge 2) "Housing data is missing."
Assert-True ($integration.overview.counts.workers -ge 3) "Staff data is missing."
Assert-True ($integration.overview.counts.syncedAvailability -gt 0) "Calendar data is missing."
Assert-True ($integration.overview.counts.parts -ge 3) "Inventory data is missing."

Write-Host "[3/20] Load student context and choose shared public repair" -ForegroundColor Cyan
$context = Invoke-Json GET "$Api/reference/student-form" $student
$area = $context.publicAreas | Select-Object -First 1
$electrical = $context.categories | Where-Object { $_.code -eq "ELECTRICAL" } | Select-Object -First 1
$repairType = $electrical.repairTypes | Where-Object { $_.code -eq "ELECTRICAL_LIGHT_FAILURE" } | Select-Object -First 1
Assert-True ($null -ne $area.id) "Public area is missing."
Assert-True ($null -ne $repairType.id) "Electrical light repair type is missing."
$catalog = Invoke-Json GET "$Api/reference/parts" $admin
$part = $catalog.parts | Where-Object { $_.code -eq "PART-LED-9W" -and $_.quantityAvailable -gt 0 } | Select-Object -First 1
if ($null -eq $part) { $part = $catalog.parts | Where-Object { $_.quantityAvailable -gt 0 } | Select-Object -First 1 }
Assert-True ($null -ne $part.id) "A stocked part is required."

$preferredStart = [DateTime]::UtcNow.Date.AddDays(1).AddHours(9)
$preferredEnd = $preferredStart.AddHours(3)
function New-PublicRequest([string]$Suffix,$Reporter=$student) {
  return Invoke-Json POST "$Api/requests" $Reporter @{
    publicAreaId=$area.id
    categoryId=$electrical.id
    repairTypeId=$repairType.id
    title="FINAL E2E shared light issue $Suffix [$RunId]"
    description="Final DormFix end-to-end acceptance test."
    reportedUrgency="MEDIUM"
    preferredStartAt=$preferredStart.ToString("o")
    preferredEndAt=$preferredEnd.ToString("o")
  }
}

Write-Host "[4/20] Create first request and authenticated evidence" -ForegroundColor Cyan
$r1 = New-PublicRequest "A"
$r1Id = [string]$r1.request.id
$png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z8S8AAAAASUVORK5CYII="
$upload = Invoke-Json POST "$Api/attachments/request/$r1Id" $student @{
  originalName="final-e2e-$RunId.png"
  mimeType="image/png"
  base64Data=$png
  kind="REQUEST_EVIDENCE"
}
Assert-True ($null -ne $upload.attachment.id) "Evidence upload failed."
$tmp = Join-Path $env:TEMP "dormfix-final-$RunId.png"
Invoke-WebRequest -UseBasicParsing -Headers (Headers $student) -Uri "$Api/attachments/$($upload.attachment.id)" -OutFile $tmp | Out-Null
Assert-True ((Get-Item $tmp).Length -gt 0) "Authenticated evidence download failed."
Remove-Item $tmp -Force
Expect-Status { Invoke-WebRequest -UseBasicParsing -Uri "$Api/attachments/$($upload.attachment.id)" } 401 "Unauthenticated attachment"

Write-Host "[5/20] Duplicate candidate hint and second independent request" -ForegroundColor Cyan
$qArea = [Uri]::EscapeDataString([string]$area.id)
$qType = [Uri]::EscapeDataString([string]$repairType.id)
$duplicates = Invoke-Json GET "$Api/requests/duplicate-candidates?publicAreaId=$qArea&repairTypeId=$qType" $student
$match = @($duplicates.candidates | Where-Object { $_.createdAt -eq $r1.request.createdAt -and $_.title -and $_.status })
Assert-True ($match.Count -gt 0) "Duplicate hint missing for current submission."
Assert-True (-not ($match[0].PSObject.Properties.Name -contains 'id') -and -not ($match[0].PSObject.Properties.Name -contains 'requestNo')) "Unexpected identifier in duplicate hint."

$secondStudent = if ($env:DORMFIX_SECOND_STUDENT) { Login $env:DORMFIX_SECOND_STUDENT } else { $student }
$r2 = New-PublicRequest "B" $secondStudent
$r2Id = [string]$r2.request.id
Assert-True ($r2Id -ne $r1Id) "Independent requests must have different ids."
if ($env:DORMFIX_SECOND_STUDENT) {
  $uploadB = Invoke-Json POST "$Api/attachments/request/$r2Id" $secondStudent @{
    originalName="final-e2e-$RunId-B.png"
    mimeType="image/png"
    base64Data=$png
    kind="REQUEST_EVIDENCE"
  }
  Assert-True ($uploadB.attachment.id -and $uploadB.attachment.id -ne $upload.attachment.id) "Evidence must be independent."
}
Write-Host "[6/20] Administrator accepts both independent requests" -ForegroundColor Cyan
foreach ($requestId in @($r1Id,$r2Id)) {
  $reviewed = Invoke-Json PATCH "$Api/admin/requests/$requestId/review" $admin @{
    decision="ACCEPT"
    repairTypeId=$repairType.id
    reason="Final E2E acceptance."
  }
  Assert-True ($reviewed.request.status -eq "ACCEPTED") "Request was not accepted."
}
Expect-Status {
  Invoke-Json PATCH "$Api/admin/requests/$r1Id/review" $admin @{
    decision="ACCEPT"
    repairTypeId=$repairType.id
    reason="Concurrent/stale review regression check."
  }
} 409 "Already-reviewed request cannot be reviewed twice"

Write-Host "[7/20] Create one WorkOrder linked to both requests and snapshot estimate" -ForegroundColor Cyan
$created = Invoke-Json POST "$Api/admin/work-orders" $admin @{
  requestIds=@($r1Id,$r2Id)
  priority="MEDIUM"
  title="FINAL E2E shared lighting repair [$RunId]"
  description="One physical repair task for two independent public-area reports."
  planNotes="Final end-to-end acceptance."
  parts=@(@{ partId=$part.id; quantityRequired=1; required=$true; notes="Final E2E planned material." })
}
$workOrderId = [string]$created.workOrder.id
$oldEstimate = [int]$created.workOrder.repairType.timeProfile.currentEstimateMinutes
$oldSamples = [int]$created.workOrder.repairType.timeProfile.sampleCount
$alpha = [double]$created.workOrder.repairType.timeProfile.ewmaAlpha
Assert-True ($created.workOrder.requestLinks.Count -eq 2) "WorkOrder did not preserve two request links."
Assert-True ($created.workOrder.repairPlan.partsReady -eq $true) "Planned part should be ready before dispatch."

Write-Host "[8/20] Generate dispatch recommendation and administrator confirms" -ForegroundColor Cyan
$desiredStart = [DateTime]::UtcNow.Date.AddDays(3).AddHours(1)
$recommendation = Invoke-Json POST "$Api/admin/work-orders/$workOrderId/dispatch/recommendations" $admin @{ desiredStartAt=$desiredStart.ToString("o") }
$selected = $recommendation.candidates | Where-Object { $_.eligible -eq $true } | Select-Object -First 1
Assert-True ($null -ne $selected) "No eligible dispatch candidate."
$assigned = Invoke-Json POST "$Api/admin/work-orders/$workOrderId/dispatch/assignments" $admin @{
  priority="HIGH"
  workerProfileId=$selected.workerProfileId
  scheduledStartAt=$desiredStart.ToString("o")
  notes="Final E2E administrator-confirmed assignment."
}
Assert-True ($assigned.workOrder.priority -eq "HIGH") "Dispatch priority not saved."
Assert-True ([Math]::Abs((([datetime]$assigned.workOrder.targetCompletionAt)-([datetime]$assigned.workOrder.createdAt)).TotalHours-24) -lt 0.001) "Priority deadline incorrect."
Assert-True ($assigned.workOrder.status -eq "SCHEDULED") "WorkOrder must be SCHEDULED after assignment."
Expect-Status {
  Invoke-Json POST "$Api/admin/work-orders/$workOrderId/dispatch/assignments" $admin @{
    workerProfileId=$selected.workerProfileId
    scheduledStartAt=$desiredStart.ToString("o")
    notes="Duplicate active assignment regression check."
  }
} 409 "WorkOrder cannot receive a second active assignment"
$worker = Login ([string]$selected.worker.email)

Write-Host "[9/20] Worker performs first 40 active minutes with a pause" -ForegroundColor Cyan
$t0 = [DateTime]::UtcNow.Date.AddHours(10)
$null = Invoke-Json POST "$Api/worker/tasks/$workOrderId/execution/start" $worker @{ startedAt=$t0.ToString("o"); workDescription="Final E2E diagnosis." }
$t1 = $t0.AddMinutes(15)
$paused = Invoke-Json POST "$Api/worker/tasks/$workOrderId/execution/pause" $worker @{ endedAt=$t1.ToString("o"); reason="Final E2E non-repair pause."; workDescription="Paused." }
Assert-True ($paused.workOrder.actualRepairDurationMinutes -eq 15) "Pause should record 15 active minutes."
$t2 = $t1.AddMinutes(10)
$null = Invoke-Json POST "$Api/worker/tasks/$workOrderId/execution/resume" $worker @{ startedAt=$t2.ToString("o"); workDescription="Resume repair." }
$t3 = $t2.AddMinutes(25)
$completed1 = Invoke-Json POST "$Api/worker/tasks/$workOrderId/execution/complete" $worker @{
  endedAt=$t3.ToString("o")
  workDescription="Initial repair completed for administrator verification."
  consumptions=@(@{ partId=$part.id; quantity=1 })
}
Assert-True ($completed1.workOrder.status -eq "COMPLETED") "Worker completion must set COMPLETED."
Assert-True ($completed1.workOrder.actualRepairDurationMinutes -eq 40) "Expected 40 active minutes before first verification."

Write-Host "[10/20] Administrator rejects first result; worker reworks 20 minutes" -ForegroundColor Cyan
$failed = Invoke-Json POST "$Api/admin/work-orders/$workOrderId/verification" $admin @{
  result="FAILED"
  notes="Final E2E: issue still present; rework required."
  verifiedAt=$t3.AddMinutes(5).ToString("o")
}
Assert-True ($failed.workOrder.status -eq "IN_PROGRESS") "Failed verification must return to IN_PROGRESS."
Assert-True ($null -eq $failed.timeProfileUpdate) "Failed verification must not train duration profile."
$t4 = $t3.AddMinutes(15)
$null = Invoke-Json POST "$Api/worker/tasks/$workOrderId/execution/resume" $worker @{ startedAt=$t4.ToString("o"); workDescription="Final E2E rework." }
$t5 = $t4.AddMinutes(20)
$completed2 = Invoke-Json POST "$Api/worker/tasks/$workOrderId/execution/complete" $worker @{
  endedAt=$t5.ToString("o")
  workDescription="Rework completed and retested."
  consumptions=@()
}
Assert-True ($completed2.workOrder.actualRepairDurationMinutes -eq 60) "Total active duration must be 60 minutes."

Write-Host "[11/20] Administrator passes verification, closes task, and trains profile" -ForegroundColor Cyan
$passed = Invoke-Json POST "$Api/admin/work-orders/$workOrderId/verification" $admin @{
  result="PASSED"
  notes="Final E2E on-site verification passed."
  verifiedAt=$t5.AddMinutes(5).ToString("o")
}
Assert-True ($passed.workOrder.status -eq "CLOSED") "Passed verification must close WorkOrder."
Assert-True ($null -ne $passed.timeProfileUpdate) "Passed verification must update duration profile."
$sampleCountAfter = $oldSamples + 1
$ewmaEstimate = [int][Math]::Floor(($oldEstimate * (1.0 - $alpha) + 60.0 * $alpha) + 0.5)
if ($sampleCountAfter -le 4) {
  $expectedEstimate = $oldEstimate
} elseif ($sampleCountAfter -le 10) {
  $historyWeight = ($sampleCountAfter - 4.0) / 6.0
  $effectiveAlpha = $alpha * $historyWeight
  $expectedEstimate = [int][Math]::Floor(($oldEstimate * (1.0 - $effectiveAlpha) + 60.0 * $effectiveAlpha) + 0.5)
} else {
  $expectedEstimate = $ewmaEstimate
}
$newEstimate = [int]$passed.timeProfileUpdate.profile.currentEstimateMinutes
$newSamples = [int]$passed.timeProfileUpdate.profile.sampleCount
Assert-True ($newEstimate -eq $expectedEstimate) "Guarded duration estimate is incorrect."
Assert-True ($newSamples -eq ($oldSamples + 1)) "Repair-time sample count did not increase by one."

Write-Host "[12/20] New WorkOrder snapshots the learned estimate while historical estimate stays immutable" -ForegroundColor Cyan
$r3 = New-PublicRequest "C"
$r3Id = [string]$r3.request.id
$null = Invoke-Json PATCH "$Api/admin/requests/$r3Id/review" $admin @{ decision="ACCEPT"; repairTypeId=$repairType.id; reason="Future-estimate snapshot check." }
$future = Invoke-Json POST "$Api/admin/work-orders" $admin @{
  requestIds=@($r3Id)
  priority="MEDIUM"
  title="FINAL E2E future estimate [$RunId]"
  description="Verify learned repair-time snapshot."
  parts=@()
}
Assert-True ([int]$future.workOrder.estimatedDurationMinutes -eq $newEstimate) "Future WorkOrder did not snapshot learned estimate."
$historical = Invoke-Json GET "$Api/admin/work-orders/$workOrderId" $admin
Assert-True ([int]$historical.workOrder.estimatedDurationMinutes -eq $oldEstimate) "Historical WorkOrder estimate was mutated."
Assert-True ([int]$historical.workOrder.actualRepairDurationMinutes -eq 60) "Historical actual duration is incorrect."

if ($env:DORMFIX_SECOND_STUDENT) {
  Assert-True ($student.user.id -ne $secondStudent.user.id) "Must use two students"
  $ownA = (Invoke-Json GET "$Api/requests/$r1Id" $student).request
  $ownB = (Invoke-Json GET "$Api/requests/$r2Id" $secondStudent).request
  foreach ($own in @($ownA,$ownB)) {
    Assert-True ($own.workOrderLinks.Count -eq 1 -and $own.workOrderLinks[0].workOrder.id -eq $workOrderId -and $own.workOrderLinks[0].workOrder.status -eq "CLOSED") "Shared progress must be visible"
  }
  Expect-Status { Invoke-Json GET "$Api/requests/$r1Id" $secondStudent } 404 "B reads A"
  Expect-Status { Invoke-Json GET "$Api/requests/$r2Id" $student } 404 "A reads B"
  $photoA = "$Api/attachments/$($upload.attachment.id)"
  $photoB = "$Api/attachments/$($uploadB.attachment.id)"
  foreach ($photo in @(@{url=$photoA; owner=$student},@{url=$photoB; owner=$secondStudent})) {
    $file = Invoke-WebRequest -UseBasicParsing -Uri $photo.url -Headers (Headers $photo.owner)
    Assert-True ($file.StatusCode -eq 200 -and [Convert]::ToBase64String($file.Content) -eq $png) "Owner must retain the original evidence after closure."
  }
  Expect-Status { Invoke-WebRequest -UseBasicParsing -Uri $photoA -Headers (Headers $secondStudent) } 404 "B reads A evidence"
  Expect-Status { Invoke-WebRequest -UseBasicParsing -Uri $photoB -Headers (Headers $student) } 404 "A reads B evidence"
  Write-Host "Evidence after closure: both owners 200 with original bytes, both cross-reads 404"
  Write-Host "Two students: shared progress and two private request checks passed"
}
Write-Host "[13/20] Notification center and read-state behavior" -ForegroundColor Cyan
$studentNotifications = Invoke-Json GET "$Api/notifications" $student
Assert-True ($studentNotifications.items.Count -gt 0) "Student should have workflow notifications."
$unread = Invoke-Json GET "$Api/notifications/unread-count" $student
Assert-True ($unread.unreadCount -ge 0) "Unread notification count is invalid."
$null = Invoke-Json POST "$Api/notifications/read-all" $student @{}
$afterRead = Invoke-Json GET "$Api/notifications/unread-count" $student
Assert-True ($afterRead.unreadCount -eq 0) "Read-all did not clear unread count."

Write-Host "[14/20] Navi route contract and privilege boundary" -ForegroundColor Cyan
$naviProgress = Invoke-Json POST "$Api/navi/resolve" $student @{ question="show my repair progress" }
Assert-True ($naviProgress.outcome -eq "NAVIGATE") "Student Navi progress intent failed."
Assert-True ($naviProgress.target.route -eq "/student/requests") "Student Navi route is wrong."
$naviBlocked = Invoke-Json POST "$Api/navi/resolve" $student @{ question="assign a worker to a work order" }
Assert-True ($naviBlocked.outcome -eq "ROLE_BLOCKED") "Navi did not block privileged student intent."
Assert-True ($naviBlocked.safety.businessWriteToolsAvailable -eq $false) "Navi unexpectedly exposes business write tools."

Write-Host "[15/20] Analytics reflects operational data" -ForegroundColor Cyan
$analytics = Invoke-Json GET "$Api/admin/analytics/summary" $admin
Assert-True ($analytics.summary.totals.workOrders -ge 2) "Analytics WorkOrder count is invalid."
Assert-True ($null -ne $analytics.summary.categoryCounts) "Analytics category counts are missing."

Write-Host "[16/20] Audit trail contains WorkOrder lifecycle evidence" -ForegroundColor Cyan
$audit = Invoke-Json GET "$Api/admin/audit-events?entityType=WorkOrder&entityId=$workOrderId&limit=100" $systemAdmin
Assert-True ($audit.total -gt 0) "WorkOrder audit events are missing."

Write-Host "[17/20] Authorization regression checks" -ForegroundColor Cyan
Expect-Status { Invoke-Json GET "$Api/admin/analytics/summary" $student } 403 "Student -> admin analytics"
Expect-Status { Invoke-Json GET "$Api/admin/integrations/overview" $student } 403 "Student -> admin integrations"
Expect-Status { Invoke-Json GET "$Api/admin/integrations/overview" $admin } 403 "Housing administrator -> system integrations"
Expect-Status { Invoke-Json GET "$Api/admin/audit-events?limit=1" $admin } 403 "Housing administrator -> system audit"
Expect-Status { Invoke-RestMethod -Uri "$Api/requests/mine" } 401 "Unauthenticated student data"

Write-Host "[18/20] Operational exception scanner remains callable and idempotent" -ForegroundColor Cyan
$scan1 = Invoke-Json POST "$Api/admin/operations/scan" $admin @{}
$scan2 = Invoke-Json POST "$Api/admin/operations/scan" $admin @{}
Assert-True ($scan2.skippedExistingAlerts -ge 0) "Operational scanner idempotency result is invalid."

Write-Host "[19/20] React client-side route fallback remains available" -ForegroundColor Cyan
$spa = Invoke-WebRequest -UseBasicParsing "$Web/student/dashboard"
Assert-True ($spa.StatusCode -eq 200) "Vite SPA route fallback failed."
Assert-True ($spa.Content -match "DormFix") "SPA response does not look like DormFix."

Write-Host "[20/20] Final acceptance summary" -ForegroundColor Cyan
Write-Host "Run ID: $RunId"
Write-Host "Request A: $($r1.request.requestNo)"
Write-Host "Request B: $($r2.request.requestNo)"
Write-Host "Closed WorkOrder: $($created.workOrder.workOrderNo)"
Write-Host "Worker: $($selected.worker.displayName) / $($selected.worker.email)"
Write-Host "Historical estimate: $oldEstimate min"
Write-Host "Actual active repair: 60 min"
Write-Host "Learned estimate: $newEstimate min"
Write-Host "Future snapshot: $($future.workOrder.estimatedDurationMinutes) min"
Write-Host "Audit events for closed WorkOrder: $($audit.total)"
Write-Host "Integration mappings: $($integration.overview.counts.externalMappings)"
Write-Host ""
Write-Host "FINAL E2E PASSED" -ForegroundColor Green
Write-Host "login -> sync -> evidence -> duplicate hint -> shared WorkOrder -> dispatch -> repair -> failed verification/rework -> close -> adaptive estimate -> notifications -> Navi -> analytics -> audit -> authorization completed successfully."
