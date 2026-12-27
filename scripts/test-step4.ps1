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

    $Json = $Body | ConvertTo-Json -Depth 16
    return Invoke-RestMethod -Method $Method -Uri $Uri -Headers $Headers -ContentType "application/json" -Body $Json
}

function Login-Headers([string]$Email) {
    $session = Invoke-RestMethod -Method POST -Uri "$BaseUrl/auth/login" -ContentType "application/json" -Body (@{ email = $Email; password = $Password } | ConvertTo-Json)
    return @{ Authorization = "Bearer $($session.accessToken)" }
}

$StudentHeaders = Login-Headers "student1@dormfix.local"
$AdminHeaders = Login-Headers "admin1@dormfix.local"

Write-Host "`n[1/10] Health check" -ForegroundColor Cyan
$health = Invoke-RestMethod -Method GET -Uri "$BaseUrl/health"
if ($health.status -ne "ok") { throw "API or database health check failed." }
Write-Host "API + DB OK"

Write-Host "`n[2/10] Load student form context" -ForegroundColor Cyan
$context = Invoke-DormFixJson -Method GET -Uri "$BaseUrl/reference/student-form" -Headers $StudentHeaders
$roomId = $context.occupancy.room.id
$electricalCategory = $context.categories | Where-Object { $_.code -eq "ELECTRICAL" } | Select-Object -First 1
$lightType = $electricalCategory.repairTypes | Where-Object { $_.code -eq "ELECTRICAL_LIGHT_FAILURE" } | Select-Object -First 1
if (-not $roomId -or -not $electricalCategory -or -not $lightType) {
    throw "Seed data is incomplete. Run npm run db:seed."
}

Write-Host "`n[3/10] Create and accept a fresh maintenance request" -ForegroundColor Cyan
$preferredStart = [DateTime]::UtcNow.Date.AddDays(1).AddHours(8)
$preferredEnd = $preferredStart.AddHours(4)
$createRequestBody = @{
    roomId = $roomId
    categoryId = $electricalCategory.id
    repairTypeId = $lightType.id
    title = "Step 4 test: dorm light dispatch"
    description = "Validate skill, availability, workload, location, and inventory in dispatch recommendation."
    reportedUrgency = "MEDIUM"
    preferredStartAt = $preferredStart.ToString("o")
    preferredEndAt = $preferredEnd.ToString("o")
}
$createdRequest = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/requests" -Headers $StudentHeaders -Body $createRequestBody
$requestId = $createdRequest.request.id

$reviewed = Invoke-DormFixJson -Method PATCH -Uri "$BaseUrl/admin/requests/$requestId/review" -Headers $AdminHeaders -Body @{
    decision = "ACCEPT"
    repairTypeId = $lightType.id
    reason = "Step 4 dispatch test accepted."
}
if ($reviewed.request.status -ne "ACCEPTED") { throw "Request acceptance failed." }

Write-Host "`n[4/10] Create WorkOrder + RepairPlan" -ForegroundColor Cyan
$parts = Invoke-DormFixJson -Method GET -Uri "$BaseUrl/reference/parts" -Headers $AdminHeaders
$ledPart = $parts.parts | Where-Object { $_.code -eq "PART-LED-9W" } | Select-Object -First 1
if (-not $ledPart) { throw "Seeded LED part is missing." }

$createdWO = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/admin/work-orders" -Headers $AdminHeaders -Body @{
    requestIds = @($requestId)
    priority = "MEDIUM"
    title = "Step 4 test: lighting repair dispatch"
    description = "Requires electrical skill and may use an LED bulb."
    planNotes = "Dispatch recommendation test."
    parts = @(@{
        partId = $ledPart.id
        quantityRequired = 1
        required = $true
        notes = "Replace the bulb if it is damaged."
    })
}
$workOrderId = $createdWO.workOrder.id
Write-Host "WorkOrder: $($createdWO.workOrder.workOrderNo)"
Write-Host "Dynamic estimate snapshot: $($createdWO.workOrder.estimatedDurationMinutes) min"

Write-Host "`n[5/10] Pick a low-collision test time in the next 7 days" -ForegroundColor Cyan
$dayOffset = Get-Random -Minimum 1 -Maximum 8
$hour = Get-Random -InputObject @(1, 2, 5, 6, 7)
$minute = if ((Get-Random -Minimum 0 -Maximum 2) -eq 0) { 0 } else { 30 }
$desiredStart = [DateTime]::UtcNow.Date.AddDays($dayOffset).AddHours($hour).AddMinutes($minute)
Write-Host "Desired start (UTC): $($desiredStart.ToString("o"))"

Write-Host "`n[6/10] Generate dispatch recommendations" -ForegroundColor Cyan
$recommendation = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/admin/work-orders/$workOrderId/dispatch/recommendations" -Headers $AdminHeaders -Body @{
    desiredStartAt = $desiredStart.ToString("o")
}
$recommendation.candidates | Select-Object rank, @{N='worker';E={$_.worker.displayName}}, eligible, skillScore, availabilityScore, workloadScore, locationScore, partsReadinessScore, totalScore | Format-Table

$selected = $recommendation.candidates | Where-Object { $_.eligible -eq $true } | Select-Object -First 1
if (-not $selected) {
    throw "No eligible worker was recommended. Re-run npm run db:seed to refresh mock calendar availability."
}
Write-Host "Selected candidate: $($selected.worker.displayName) / $($selected.worker.email)"

Write-Host "`n[7/10] Administrator confirms assignment + schedule" -ForegroundColor Cyan
$assigned = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/admin/work-orders/$workOrderId/dispatch/assignments" -Headers $AdminHeaders -Body @{
    workerProfileId = $selected.workerProfileId
    scheduledStartAt = $desiredStart.ToString("o")
    notes = "Step 4 test assignment."
}
if ($assigned.workOrder.status -ne "SCHEDULED") { throw "WorkOrder should be SCHEDULED after assignment." }
if ($assigned.workOrder.assignments.Count -lt 1) { throw "No assignment was created." }
Write-Host "WorkOrder status: $($assigned.workOrder.status)"
Write-Host "Reserved part rows: $($assigned.workOrder.partReservations.Count)"

Write-Host "`n[8/10] Read latest recommendation history" -ForegroundColor Cyan
$latest = Invoke-DormFixJson -Method GET -Uri "$BaseUrl/admin/work-orders/$workOrderId/dispatch/recommendations/latest" -Headers $AdminHeaders
if (-not $latest.run -or $latest.run.candidates.Count -lt 1) { throw "Recommendation history was not stored." }
Write-Host "Recommendation run persisted: $($latest.run.id)"

Write-Host "`n[9/10] Worker reads personal task list" -ForegroundColor Cyan
$WorkerHeaders = Login-Headers $selected.worker.email
$workerTasks = Invoke-DormFixJson -Method GET -Uri "$BaseUrl/worker/tasks" -Headers $WorkerHeaders
$task = $workerTasks.tasks | Where-Object { $_.workOrderId -eq $workOrderId } | Select-Object -First 1
if (-not $task) { throw "Assigned worker cannot see the new task." }
Write-Host "Worker task visible: $($task.workOrder.workOrderNo)"

Write-Host "`n[10/10] Final WorkOrder detail" -ForegroundColor Cyan
$detail = Invoke-DormFixJson -Method GET -Uri "$BaseUrl/admin/work-orders/$workOrderId" -Headers $AdminHeaders
$detail.workOrder | ConvertTo-Json -Depth 12

Write-Host "`nSTEP 4 PASSED" -ForegroundColor Green
Write-Host "Recommendation -> admin confirmation -> schedule -> parts reservation -> worker task completed successfully."
