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

    $Json = $Body | ConvertTo-Json -Depth 30
    return Invoke-RestMethod -Method $Method -Uri $Uri -Headers $Headers -ContentType "application/json" -Body $Json
}

function Login-Headers([string]$Email) {
    $session = Invoke-RestMethod -Method POST -Uri "$BaseUrl/auth/login" -ContentType "application/json" -Body (@{ email = $Email; password = $Password } | ConvertTo-Json)
    return @{ Authorization = "Bearer $($session.accessToken)" }
}

$StudentHeaders = Login-Headers "student1@dormfix.local"
$AdminHeaders = Login-Headers "admin1@dormfix.local"

function New-AcceptedLightRequest {
    param(
        [string]$Title,
        [string]$Description,
        $RoomId,
        $CategoryId,
        $RepairTypeId
    )

    $preferredStart = [DateTime]::UtcNow.Date.AddDays(1).AddHours(8)
    $preferredEnd = $preferredStart.AddHours(4)
    $createdRequest = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/requests" -Headers $StudentHeaders -Body @{
        roomId = $RoomId
        categoryId = $CategoryId
        repairTypeId = $RepairTypeId
        title = $Title
        description = $Description
        reportedUrgency = "MEDIUM"
        preferredStartAt = $preferredStart.ToString("o")
        preferredEndAt = $preferredEnd.ToString("o")
    }

    $requestId = $createdRequest.request.id
    $reviewed = Invoke-DormFixJson -Method PATCH -Uri "$BaseUrl/admin/requests/$requestId/review" -Headers $AdminHeaders -Body @{
        decision = "ACCEPT"
        repairTypeId = $RepairTypeId
        reason = "Step 6 verification test accepted."
    }
    if ($reviewed.request.status -ne "ACCEPTED") { throw "Request acceptance failed." }
    return $requestId
}

Write-Host "`n[1/16] Health check" -ForegroundColor Cyan
$health = Invoke-RestMethod -Method GET -Uri "$BaseUrl/health"
if ($health.status -ne "ok") { throw "API or database health check failed." }

Write-Host "`n[2/16] Load reference data" -ForegroundColor Cyan
$context = Invoke-DormFixJson -Method GET -Uri "$BaseUrl/reference/student-form" -Headers $StudentHeaders
$roomId = $context.occupancy.room.id
$electricalCategory = $context.categories | Where-Object { $_.code -eq "ELECTRICAL" } | Select-Object -First 1
$lightType = $electricalCategory.repairTypes | Where-Object { $_.code -eq "ELECTRICAL_LIGHT_FAILURE" } | Select-Object -First 1
$parts = Invoke-DormFixJson -Method GET -Uri "$BaseUrl/reference/parts" -Headers $AdminHeaders
$ledPart = $parts.parts | Where-Object { $_.code -eq "PART-LED-9W" } | Select-Object -First 1
if (-not $roomId -or -not $lightType -or -not $ledPart) { throw "Seed data is incomplete." }

Write-Host "`n[3/16] Create WorkOrder and snapshot the current duration profile" -ForegroundColor Cyan
$requestId = New-AcceptedLightRequest -Title "Step 6 test: verification and adaptive duration" -Description "Validate failed verification, rework, closure, and EWMA learning." -RoomId $roomId -CategoryId $electricalCategory.id -RepairTypeId $lightType.id
$createdWO = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/admin/work-orders" -Headers $AdminHeaders -Body @{
    requestIds = @($requestId)
    priority = "MEDIUM"
    title = "Step 6 test: verified lighting repair"
    description = "Administrator verification and repair-duration learning test."
    planNotes = "Step 6 verification test."
    parts = @(@{
        partId = $ledPart.id
        quantityRequired = 1
        required = $true
        notes = "Reserve one LED bulb."
    })
}
$workOrderId = $createdWO.workOrder.id
$oldEstimate = [int]$createdWO.workOrder.repairType.timeProfile.currentEstimateMinutes
$oldSampleCount = [int]$createdWO.workOrder.repairType.timeProfile.sampleCount
$alpha = [double]$createdWO.workOrder.repairType.timeProfile.ewmaAlpha
Write-Host "WorkOrder: $($createdWO.workOrder.workOrderNo)"
Write-Host "Profile before verification: estimate=$oldEstimate min, samples=$oldSampleCount, alpha=$alpha"

Write-Host "`n[4/16] Dispatch and schedule" -ForegroundColor Cyan
$desiredStart = [DateTime]::UtcNow.Date.AddDays(2).AddHours(9)
$recommendation = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/admin/work-orders/$workOrderId/dispatch/recommendations" -Headers $AdminHeaders -Body @{
    desiredStartAt = $desiredStart.ToString("o")
}
$selected = $recommendation.candidates | Where-Object { $_.eligible -eq $true } | Select-Object -First 1
if (-not $selected) { throw "No eligible worker was recommended." }
$assigned = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/admin/work-orders/$workOrderId/dispatch/assignments" -Headers $AdminHeaders -Body @{
    workerProfileId = $selected.workerProfileId
    scheduledStartAt = $desiredStart.ToString("o")
    notes = "Step 6 verification assignment."
}
if ($assigned.workOrder.status -ne "SCHEDULED") { throw "WorkOrder should be SCHEDULED." }
$WorkerHeaders = Login-Headers $selected.worker.email
Write-Host "Worker: $($selected.worker.email)"

Write-Host "`n[5/16] Complete 45 active repair minutes" -ForegroundColor Cyan
$session1Start = [DateTime]::UtcNow.Date.AddHours(10)
$null = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/worker/tasks/$workOrderId/execution/start" -Headers $WorkerHeaders -Body @{
    startedAt = $session1Start.ToString("o")
    workDescription = "Initial diagnosis and repair."
}
$session1End = $session1Start.AddMinutes(20)
$null = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/worker/tasks/$workOrderId/execution/pause" -Headers $WorkerHeaders -Body @{
    endedAt = $session1End.ToString("o")
    reason = "Non-repair interruption."
    workDescription = "Initial repair stage paused."
}
$session2Start = $session1End.AddMinutes(10)
$null = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/worker/tasks/$workOrderId/execution/resume" -Headers $WorkerHeaders -Body @{
    startedAt = $session2Start.ToString("o")
    workDescription = "Repair resumed."
}
$session2End = $session2Start.AddMinutes(25)
$completed1 = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/worker/tasks/$workOrderId/execution/complete" -Headers $WorkerHeaders -Body @{
    endedAt = $session2End.ToString("o")
    workDescription = "LED bulb replaced; initial functional test completed."
    consumptions = @(@{
        partId = $ledPart.id
        quantity = 1
    })
}
if ($completed1.workOrder.status -ne "COMPLETED") { throw "First worker completion should set COMPLETED." }
if ($completed1.workOrder.actualRepairDurationMinutes -ne 45) { throw "Expected 45 active minutes before verification." }
Write-Host "Actual duration before first verification: 45 min"

Write-Host "`n[6/16] Administrator rejects the first repair result" -ForegroundColor Cyan
$failedVerification = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/admin/work-orders/$workOrderId/verification" -Headers $AdminHeaders -Body @{
    result = "FAILED"
    notes = "Fixture still flickers after the first repair; additional work is required."
    verifiedAt = $session2End.AddMinutes(5).ToString("o")
}
if ($failedVerification.workOrder.status -ne "IN_PROGRESS") { throw "Failed verification must return the WorkOrder to IN_PROGRESS." }
if ($null -ne $failedVerification.timeProfileUpdate) { throw "A failed verification must not update the duration profile." }
if ($failedVerification.workOrder.repairType.timeProfile.currentEstimateMinutes -ne $oldEstimate) { throw "Failed verification changed the duration estimate unexpectedly." }
if ($failedVerification.workOrder.repairType.timeProfile.sampleCount -ne $oldSampleCount) { throw "Failed verification changed the sample count unexpectedly." }
Write-Host "Failed verification recorded; duration profile unchanged."

Write-Host "`n[7/16] Assigned worker resumes rework" -ForegroundColor Cyan
$reworkStart = $session2End.AddMinutes(15)
$resumed = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/worker/tasks/$workOrderId/execution/resume" -Headers $WorkerHeaders -Body @{
    startedAt = $reworkStart.ToString("o")
    workDescription = "Rework started after administrator verification failure."
}
if ($resumed.workOrder.status -ne "IN_PROGRESS") { throw "Rework resume failed." }

Write-Host "`n[8/16] Worker completes 15 additional active minutes" -ForegroundColor Cyan
$reworkEnd = $reworkStart.AddMinutes(15)
$completed2 = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/worker/tasks/$workOrderId/execution/complete" -Headers $WorkerHeaders -Body @{
    endedAt = $reworkEnd.ToString("o")
    workDescription = "Electrical connection tightened; fixture retested successfully."
    consumptions = @()
}
if ($completed2.workOrder.status -ne "COMPLETED") { throw "Rework completion should return the WorkOrder to COMPLETED." }
if ($completed2.workOrder.actualRepairDurationMinutes -ne 60) { throw "Expected 60 total active repair minutes after rework." }
Write-Host "Verified repair candidate duration: 60 active min"

Write-Host "`n[9/16] Administrator passes the repaired result" -ForegroundColor Cyan
$verifiedAt = $reworkEnd.AddMinutes(5)
$passedVerification = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/admin/work-orders/$workOrderId/verification" -Headers $AdminHeaders -Body @{
    result = "PASSED"
    notes = "On-site verification passed; lighting is stable."
    verifiedAt = $verifiedAt.ToString("o")
}
if ($passedVerification.workOrder.status -ne "CLOSED") { throw "Passed verification must close the WorkOrder." }
if (-not $passedVerification.workOrder.closedAt) { throw "Closed WorkOrder must have closedAt." }
if (-not $passedVerification.timeProfileUpdate) { throw "Passed verification should return a duration-profile update." }

Write-Host "`n[10/16] Verify guarded duration-profile update" -ForegroundColor Cyan
$sampleCountAfter = $oldSampleCount + 1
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
$newEstimate = [int]$passedVerification.timeProfileUpdate.profile.currentEstimateMinutes
$newSampleCount = [int]$passedVerification.timeProfileUpdate.profile.sampleCount
if ($newEstimate -ne $expectedEstimate) { throw "Expected guarded duration estimate $expectedEstimate but received $newEstimate." }
if ($newSampleCount -ne ($oldSampleCount + 1)) { throw "RepairTimeProfile sample count did not increment exactly once." }
if ($passedVerification.timeProfileUpdate.update.actualDurationMinutes -ne 60) { throw "Profile update should learn from 60 verified active minutes." }
Write-Host "Estimate updated: $oldEstimate -> $newEstimate min; samples: $oldSampleCount -> $newSampleCount"

Write-Host "`n[11/16] Confirm assignment completion and verification history" -ForegroundColor Cyan
$activeAssignments = @($passedVerification.workOrder.assignments | Where-Object { $_.status -eq "ACTIVE" })
$completedAssignments = @($passedVerification.workOrder.assignments | Where-Object { $_.status -eq "COMPLETED" })
if ($activeAssignments.Count -ne 0) { throw "No ACTIVE assignment should remain after successful verification." }
if ($completedAssignments.Count -lt 1) { throw "The active assignment should become COMPLETED after successful verification." }
$verificationResults = @($passedVerification.workOrder.verifications | ForEach-Object { $_.result })
if (-not ($verificationResults -contains "FAILED")) { throw "FAILED verification history is missing." }
if (-not ($verificationResults -contains "PASSED")) { throw "PASSED verification history is missing." }
Write-Host "Verification history contains FAILED and PASSED records."

Write-Host "`n[12/16] Confirm repair-time learning audit row" -ForegroundColor Cyan
$profileUpdates = @($passedVerification.workOrder.repairTimeProfileUpdates)
if ($profileUpdates.Count -ne 1) { throw "This WorkOrder should contribute exactly one repair-time sample." }
if ($profileUpdates[0].sourceWorkOrderId -ne $workOrderId) { throw "Repair-time update source WorkOrder is incorrect." }

Write-Host "`n[13/16] Create a new request after learning" -ForegroundColor Cyan
$requestId2 = New-AcceptedLightRequest -Title "Step 6 test: future estimate snapshot" -Description "Verify that a future WorkOrder uses the learned duration estimate." -RoomId $roomId -CategoryId $electricalCategory.id -RepairTypeId $lightType.id

Write-Host "`n[14/16] Create a future WorkOrder using the learned estimate" -ForegroundColor Cyan
$futureWO = Invoke-DormFixJson -Method POST -Uri "$BaseUrl/admin/work-orders" -Headers $AdminHeaders -Body @{
    requestIds = @($requestId2)
    priority = "MEDIUM"
    title = "Step 6 test: learned estimate snapshot"
    description = "The WorkOrder should snapshot the current learned repair duration."
    planNotes = "No dispatch required for this verification."
    parts = @()
}
if ($futureWO.workOrder.estimatedDurationMinutes -ne $newEstimate) {
    throw "Future WorkOrder did not snapshot the learned estimate."
}
Write-Host "Future WorkOrder estimate snapshot: $($futureWO.workOrder.estimatedDurationMinutes) min"

Write-Host "`n[15/16] Verify immutable historical estimate snapshot" -ForegroundColor Cyan
$closedDetail = Invoke-DormFixJson -Method GET -Uri "$BaseUrl/admin/work-orders/$workOrderId" -Headers $AdminHeaders
if ($closedDetail.workOrder.estimatedDurationMinutes -ne $oldEstimate) {
    throw "Historical WorkOrder estimate changed after profile learning."
}
if ($closedDetail.workOrder.actualRepairDurationMinutes -ne 60) {
    throw "Historical actual repair duration should remain 60 minutes."
}
Write-Host "Historical WorkOrder remains estimate=$oldEstimate min, actual=60 min."

Write-Host "`n[16/16] Final verification detail" -ForegroundColor Cyan
$final = Invoke-DormFixJson -Method GET -Uri "$BaseUrl/admin/work-orders/$workOrderId/verification" -Headers $AdminHeaders
Write-Host "Status: $($final.workOrder.status)"
Write-Host "Closed at: $($final.workOrder.closedAt)"
Write-Host "Actual active duration: $($final.workOrder.actualRepairDurationMinutes) min"
Write-Host "Current learned estimate: $($final.workOrder.repairType.timeProfile.currentEstimateMinutes) min"
Write-Host "Verification rows: $($final.workOrder.verifications.Count)"

Write-Host "`nSTEP 6 PASSED" -ForegroundColor Green
Write-Host "failed verification -> rework -> passed verification -> CLOSED -> EWMA learning -> future estimate snapshot completed successfully."
