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

    $Json = $Body | ConvertTo-Json -Depth 20
    return Invoke-RestMethod -Method $Method -Uri $Uri -Headers $Headers -ContentType "application/json" -Body $Json
}

function Login-Headers([string]$Email) {
    $session = Invoke-RestMethod -Method POST -Uri "$BaseUrl/auth/login" -ContentType "application/json" -Body (@{ email = $Email; password = $Password } | ConvertTo-Json)
    return @{ Authorization = "Bearer $($session.accessToken)" }
}

$StudentHeaders = Login-Headers "student1@dormfix.local"
$AdminHeaders = Login-Headers "admin1@dormfix.local"

Write-Host "`n[1/12] Health check" -ForegroundColor Cyan
$health = Invoke-RestMethod -Method GET -Uri "$BaseUrl/health"
if ($health.status -ne "ok") { throw "API or database health check failed." }

Write-Host "`n[2/12] Load reference data" -ForegroundColor Cyan
$context = Invoke-DormFixJson -Method GET -Uri "$BaseUrl/reference/student-form" -Headers $StudentHeaders
$roomId = $context.occupancy.room.id
$electricalCategory = $context.categories | Where-Object { $_.code -eq "ELECTRICAL" } | Select-Object -First 1
$lightType = $electricalCategory.repairTypes | Where-Object { $_.code -eq "ELECTRICAL_LIGHT_FAILURE" } | Select-Object -First 1
$parts = Invoke-DormFixJson -Method GET -Uri "$BaseUrl/reference/parts" -Headers $AdminHeaders
$ledPart = $parts.parts | Where-Object { $_.code -eq "PART-LED-9W" } | Select-Object -First 1
if (-not $roomId -or -not $lightType -or -not $ledPart) { throw "Seed data is incomplete." }

Write-Host "`n[3/12] Create request and WorkOrder" -ForegroundColor Cyan
$preferredStart = [DateTime]::UtcNow.Date.AddDays(1).AddHours(8)
$preferredEnd = $preferredStart.AddHours(4)
$createdRequest = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/requests" -Headers $StudentHeaders -Body @{
    roomId = $roomId
    categoryId = $electricalCategory.id
    repairTypeId = $lightType.id
    title = "Step 5 test: repair execution"
    description = "Validate active repair time and inventory consumption."
    reportedUrgency = "MEDIUM"
    preferredStartAt = $preferredStart.ToString("o")
    preferredEndAt = $preferredEnd.ToString("o")
}
$requestId = $createdRequest.request.id

$reviewed = Invoke-DormFixJson -Method PATCH -Uri "$BaseUrl/admin/requests/$requestId/review" -Headers $AdminHeaders -Body @{
    decision = "ACCEPT"
    repairTypeId = $lightType.id
    reason = "Step 5 test accepted."
}
if ($reviewed.request.status -ne "ACCEPTED") { throw "Request acceptance failed." }

$createdWO = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/admin/work-orders" -Headers $AdminHeaders -Body @{
    requestIds = @($requestId)
    priority = "MEDIUM"
    title = "Step 5 test: lighting repair execution"
    description = "Repair execution timing and part consumption test."
    planNotes = "Step 5 execution test."
    parts = @(@{
        partId = $ledPart.id
        quantityRequired = 1
        required = $true
        notes = "Reserve one LED bulb."
    })
}
$workOrderId = $createdWO.workOrder.id
Write-Host "WorkOrder: $($createdWO.workOrder.workOrderNo)"

Write-Host "`n[4/12] Dispatch and schedule" -ForegroundColor Cyan
$desiredStart = [DateTime]::UtcNow.Date.AddDays(2).AddHours(9)
$recommendation = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/admin/work-orders/$workOrderId/dispatch/recommendations" -Headers $AdminHeaders -Body @{
    desiredStartAt = $desiredStart.ToString("o")
}
$selected = $recommendation.candidates | Where-Object { $_.eligible -eq $true } | Select-Object -First 1
if (-not $selected) { throw "No eligible worker was recommended." }
$assigned = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/admin/work-orders/$workOrderId/dispatch/assignments" -Headers $AdminHeaders -Body @{
    workerProfileId = $selected.workerProfileId
    scheduledStartAt = $desiredStart.ToString("o")
    notes = "Step 5 execution assignment."
}
if ($assigned.workOrder.status -ne "SCHEDULED") { throw "WorkOrder should be SCHEDULED." }
$WorkerHeaders = Login-Headers $selected.worker.email
Write-Host "Worker: $($selected.worker.displayName)"

Write-Host "`n[5/12] Start first active repair session" -ForegroundColor Cyan
$session1Start = [DateTime]::UtcNow.Date.AddHours(10)
$started = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/worker/tasks/$workOrderId/execution/start" -Headers $WorkerHeaders -Body @{
    startedAt = $session1Start.ToString("o")
    workDescription = "Initial diagnosis and fixture inspection."
}
if ($started.workOrder.status -ne "IN_PROGRESS") { throw "WorkOrder should be IN_PROGRESS." }

Write-Host "`n[6/12] Pause after 20 active minutes" -ForegroundColor Cyan
$session1End = $session1Start.AddMinutes(20)
$paused = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/worker/tasks/$workOrderId/execution/pause" -Headers $WorkerHeaders -Body @{
    endedAt = $session1End.ToString("o")
    reason = "Short non-repair interruption."
    workDescription = "Diagnosis complete; paused before replacement."
}
if ($paused.workOrder.actualRepairDurationMinutes -ne 20) {
    throw "Expected 20 active minutes after the first session."
}
Write-Host "Active repair minutes after pause: $($paused.workOrder.actualRepairDurationMinutes)"

Write-Host "`n[7/12] Resume after a 10-minute pause" -ForegroundColor Cyan
$session2Start = $session1End.AddMinutes(10)
$resumed = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/worker/tasks/$workOrderId/execution/resume" -Headers $WorkerHeaders -Body @{
    startedAt = $session2Start.ToString("o")
    workDescription = "Replacement work resumed."
}
if ($resumed.workOrder.status -ne "IN_PROGRESS") { throw "Resume failed." }

Write-Host "`n[8/12] Complete after another 25 active minutes and consume one part" -ForegroundColor Cyan
$session2End = $session2Start.AddMinutes(25)
$completed = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/worker/tasks/$workOrderId/execution/complete" -Headers $WorkerHeaders -Body @{
    endedAt = $session2End.ToString("o")
    workDescription = "LED bulb replaced and fixture tested successfully."
    consumptions = @(@{
        partId = $ledPart.id
        quantity = 1
    })
}
if ($completed.workOrder.status -ne "COMPLETED") { throw "Worker completion should set COMPLETED." }
if ($completed.workOrder.actualRepairDurationMinutes -ne 45) {
    throw "Expected 45 active repair minutes. Pause time must not be counted."
}
Write-Host "Actual active repair duration: $($completed.workOrder.actualRepairDurationMinutes) min"

Write-Host "`n[9/12] Verify repair records" -ForegroundColor Cyan
$records = $completed.workOrder.repairRecords
if ($records.Count -ne 2) { throw "Expected exactly two repair sessions." }
if ($records[0].actualRepairMinutes -ne 20) { throw "First session should be 20 minutes." }
if ($records[1].actualRepairMinutes -ne 25) { throw "Second session should be 25 minutes." }
Write-Host "Repair sessions: 20 min + 25 min; 10-minute pause excluded."

Write-Host "`n[10/12] Verify part consumption and reservation release" -ForegroundColor Cyan
$consumptions = @($records | ForEach-Object { $_.partConsumptions } | Where-Object { $_ })
$consumedQuantity = ($consumptions | Measure-Object -Property quantity -Sum).Sum
if ($consumedQuantity -ne 1) { throw "Expected one consumed LED part." }
$activeReservations = @($completed.workOrder.partReservations | Where-Object { $_.status -eq "RESERVED" })
if ($activeReservations.Count -ne 0) { throw "No active reservation should remain after completion." }
Write-Host "Consumed quantity: $consumedQuantity; active reservations: 0"

Write-Host "`n[11/12] Confirm assignment and status history" -ForegroundColor Cyan
$activeAssignment = $completed.workOrder.assignments | Where-Object { $_.status -eq "ACTIVE" } | Select-Object -First 1
if (-not $activeAssignment) { throw "Assignment must remain ACTIVE until administrator verification." }
$lastStatus = $completed.workOrder.statusHistory | Select-Object -Last 1
if ($lastStatus.toStatus -ne "COMPLETED") { throw "Last WorkOrder status should be COMPLETED." }

Write-Host "`n[12/12] Final execution detail" -ForegroundColor Cyan
$detail = Invoke-DormFixJson -Method GET -Uri "$BaseUrl/worker/tasks/$workOrderId/execution" -Headers $WorkerHeaders
Write-Host "Status: $($detail.workOrder.status)"
Write-Host "Estimated duration snapshot: $($detail.workOrder.estimatedDurationMinutes) min"
Write-Host "Actual active duration: $($detail.workOrder.actualRepairDurationMinutes) min"
Write-Host "Repair session rows: $($detail.workOrder.repairRecords.Count)"

Write-Host "`nSTEP 5 PASSED" -ForegroundColor Green
Write-Host "start -> pause -> resume -> complete -> active-time total -> reserved-part consumption completed successfully."
