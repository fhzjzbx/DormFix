$ErrorActionPreference = "Stop"

$BaseUrl = "http://localhost:3000/api"
$Password = "DormFix123!"

function Login-Headers([string]$Email) {
  $session = Invoke-RestMethod -Method POST -Uri "$BaseUrl/auth/login" -ContentType "application/json" -Body (@{ email = $Email; password = $Password } | ConvertTo-Json)
  return @{ Authorization = "Bearer $($session.accessToken)" }
}

$Headers = Login-Headers "system.admin@dormfix.local"

function Assert-True([bool]$Condition, [string]$Message) {
  if (-not $Condition) { throw "ASSERTION FAILED: $Message" }
}

function Run-Sync([string]$System) {
  $body = @{ syncType = "FULL" } | ConvertTo-Json
  return Invoke-RestMethod -Method Post -Uri "$BaseUrl/admin/integrations/$System/sync" -Headers $Headers -ContentType "application/json" -Body $body
}

Write-Host "[1/12] Health check" -ForegroundColor Cyan
$health = Invoke-RestMethod -Uri "$BaseUrl/health"
Assert-True ($health.status -eq "ok") "API health check failed."

Write-Host "[2/12] Read integration overview before synchronization" -ForegroundColor Cyan
$before = Invoke-RestMethod -Uri "$BaseUrl/admin/integrations/overview" -Headers $Headers
$beforeDormitories = [int]$before.overview.counts.dormitories
$beforeMappings = [int]$before.overview.counts.externalMappings

Write-Host "[3/12] Synchronize HOUSING master data and occupancies" -ForegroundColor Cyan
$housing = Run-Sync "HOUSING"
Assert-True ($housing.job.status -eq "SUCCEEDED") "HOUSING sync did not succeed."
Assert-True ($housing.job.failureCount -eq 0) "HOUSING sync has failures."
Write-Host "Housing processed: $($housing.job.processedCount); logs: $($housing.job.logs.Count)"

Write-Host "[4/12] Synchronize STAFF profiles and skills" -ForegroundColor Cyan
$staff = Run-Sync "STAFF"
Assert-True ($staff.job.status -eq "SUCCEEDED") "STAFF sync did not succeed."
Assert-True ($staff.job.failureCount -eq 0) "STAFF sync has failures."

Write-Host "[5/12] Synchronize CALENDAR availability" -ForegroundColor Cyan
$calendar = Run-Sync "CALENDAR"
Assert-True ($calendar.job.status -eq "SUCCEEDED") "CALENDAR sync did not succeed."
Assert-True ($calendar.job.failureCount -eq 0) "CALENDAR sync has failures."

Write-Host "[6/12] Synchronize INVENTORY parts and stock" -ForegroundColor Cyan
$inventory = Run-Sync "INVENTORY"
Assert-True ($inventory.job.status -eq "SUCCEEDED") "INVENTORY sync did not succeed."
Assert-True ($inventory.job.failureCount -eq 0) "INVENTORY sync has failures."

Write-Host "[7/12] Verify integrated local projections" -ForegroundColor Cyan
$after = Invoke-RestMethod -Uri "$BaseUrl/admin/integrations/overview" -Headers $Headers
Assert-True ($after.overview.counts.dormitories -ge 2) "Expected at least two dormitories after HOUSING sync."
Assert-True ($after.overview.counts.workers -ge 3) "Expected at least three workers after STAFF sync."
Assert-True ($after.overview.counts.syncedAvailability -gt 0) "Expected synchronized calendar availability."
Assert-True ($after.overview.counts.parts -ge 3) "Expected at least three parts after INVENTORY sync."
Assert-True ($after.overview.counts.externalMappings -gt $beforeMappings) "Expected new external mappings."

$dormB = $after.overview.dormitories | Where-Object { $_.code -eq "DORM-B" }
Assert-True ($null -ne $dormB) "DORM-B from mock housing system was not synchronized."
$zhao = $after.overview.workers | Where-Object { $_.externalStaffId -eq "STAFF-M-003" }
Assert-True ($null -ne $zhao) "STAFF-M-003 from mock staff system was not synchronized."
$fuse = $after.overview.parts | Where-Object { $_.code -eq "PART-FUSE-10A" }
Assert-True ($null -ne $fuse) "PART-FUSE-10A from mock inventory system was not synchronized."

Write-Host "[8/12] Verify sync-job history" -ForegroundColor Cyan
$jobs = Invoke-RestMethod -Uri "$BaseUrl/admin/integrations/jobs" -Headers $Headers
Assert-True ($jobs.jobs.Count -ge 4) "Expected at least four synchronization jobs."

Write-Host "[9/12] Read one persisted sync job and logs" -ForegroundColor Cyan
$jobDetail = Invoke-RestMethod -Uri "$BaseUrl/admin/integrations/jobs/$($housing.job.id)" -Headers $Headers
Assert-True ($jobDetail.job.logs.Count -gt 0) "Expected persisted HOUSING sync logs."

Write-Host "[10/12] Verify idempotent HOUSING re-sync" -ForegroundColor Cyan
$preRepeat = Invoke-RestMethod -Uri "$BaseUrl/admin/integrations/overview" -Headers $Headers
$repeat = Run-Sync "HOUSING"
Assert-True ($repeat.job.status -eq "SUCCEEDED") "Repeated HOUSING sync failed."
$postRepeat = Invoke-RestMethod -Uri "$BaseUrl/admin/integrations/overview" -Headers $Headers
Assert-True ($preRepeat.overview.counts.dormitories -eq $postRepeat.overview.counts.dormitories) "Repeated sync duplicated dormitories."
Assert-True ($preRepeat.overview.counts.rooms -eq $postRepeat.overview.counts.rooms) "Repeated sync duplicated rooms."
Assert-True ($preRepeat.overview.counts.activeOccupancies -eq $postRepeat.overview.counts.activeOccupancies) "Repeated sync duplicated active occupancies."

Write-Host "[11/12] Print integration counts" -ForegroundColor Cyan
$postRepeat.overview.counts | Format-List

Write-Host "[12/12] Final checks" -ForegroundColor Cyan
Assert-True ($postRepeat.overview.counts.dormitories -ge $beforeDormitories) "Dormitory count unexpectedly decreased."
Assert-True (($postRepeat.overview.lastJobs | Where-Object { $_.status -eq "FAILED" }).Count -eq 0) "A recent integration job failed."

Write-Host ""
Write-Host "STEP 7 PASSED" -ForegroundColor Green
Write-Host "housing -> occupancy -> staff/skills -> calendar -> inventory -> sync audit -> idempotent re-sync completed successfully."
