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

function Resolve-Navi([hashtable]$Headers, [string]$Question) {
  $body = @{ question = $Question } | ConvertTo-Json
  return Invoke-RestMethod -Method Post -Uri "$Base/navi/resolve" -Headers $Headers -ContentType "application/json" -Body $body
}

Write-Host "[1/12] Health check and role logins" -ForegroundColor Cyan
$health = Invoke-RestMethod -Uri "$Base/health"
Assert-True ($health.status -eq "ok") "Health check failed."
$student = Login "student1@dormfix.local"
$admin = Login "admin1@dormfix.local"
$systemAdmin = Login "system.admin@dormfix.local"
$worker = Login "worker.wang@dormfix.local"
$StudentHeaders = Bearer $student.accessToken
$AdminHeaders = Bearer $admin.accessToken
$SystemAdminHeaders = Bearer $systemAdmin.accessToken
$WorkerHeaders = Bearer $worker.accessToken

Write-Host "[2/12] Student capabilities contain only whitelisted student routes" -ForegroundColor Cyan
$studentCaps = Invoke-RestMethod -Uri "$Base/navi/capabilities" -Headers $StudentHeaders
Assert-True ($studentCaps.role -eq "STUDENT") "Student Navi role is incorrect."
$badStudentRoute = $studentCaps.capabilities | Where-Object { $_.route -like "/admin/*" -or $_.route -like "/worker/*" } | Select-Object -First 1
Assert-True ($null -eq $badStudentRoute) "Student capabilities exposed a privileged route."

Write-Host "[3/12] Student intent: create maintenance request" -ForegroundColor Cyan
$create = Resolve-Navi $StudentHeaders "I want to submit a maintenance request"
Assert-True ($create.outcome -eq "NAVIGATE") "Create-request intent did not navigate."
Assert-True ($create.intent.code -eq "CREATE_MAINTENANCE_REQUEST") "Create-request intent code is incorrect."
Assert-True ($create.target.route -eq "/student/requests/new") "Create-request route is incorrect."
Assert-True ($create.requiresUserConfirmation -eq $true) "Navigation should require user confirmation."

Write-Host "[4/12] Student intent: view repair progress" -ForegroundColor Cyan
$progress = Resolve-Navi $StudentHeaders "show my repair progress"
Assert-True ($progress.outcome -eq "NAVIGATE") "Student progress intent did not navigate."
Assert-True ($progress.target.route -eq "/student/requests") "Student progress route is incorrect."

Write-Host "[5/12] Administrator intent: review pending requests" -ForegroundColor Cyan
$review = Resolve-Navi $AdminHeaders "show pending requests for review"
Assert-True ($review.outcome -eq "NAVIGATE") "Admin review intent did not navigate."
Assert-True ($review.target.route -eq "/admin/requests") "Admin review route is incorrect."

Write-Host "[6/12] Worker intent: view assigned repair tasks" -ForegroundColor Cyan
$tasks = Resolve-Navi $WorkerHeaders "show my repair tasks"
Assert-True ($tasks.outcome -eq "NAVIGATE") "Worker task intent did not navigate."
Assert-True ($tasks.target.route -eq "/worker/tasks") "Worker task route is incorrect."

Write-Host "[7/12] Role boundary blocks student dispatch request" -ForegroundColor Cyan
$blocked = Resolve-Navi $StudentHeaders "assign a worker to a work order"
Assert-True ($blocked.outcome -eq "ROLE_BLOCKED") "Privileged student intent was not role-blocked."
Assert-True ($null -eq $blocked.target) "Role-blocked response must not expose a target route."

Write-Host "[8/12] Unknown topic falls back to allowed menu suggestions" -ForegroundColor Cyan
$fallback = Resolve-Navi $StudentHeaders "tell me the weather on mars"
Assert-True ($fallback.outcome -eq "FALLBACK") "Unknown topic should use fallback."
$badFallbackRoute = $fallback.suggestions | Where-Object { $_.route -like "/admin/*" -or $_.route -like "/worker/*" } | Select-Object -First 1
Assert-True ($null -eq $badFallbackRoute) "Fallback exposed a route outside the student whitelist."

Write-Host "[9/12] Navi safety contract exposes no business write tools" -ForegroundColor Cyan
Assert-True ($create.safety.routeWhitelistApplied -eq $true) "Route whitelist flag is false."
Assert-True ($create.safety.businessWriteToolsAvailable -eq $false) "Navi unexpectedly exposes business write tools."
Assert-True ($create.safety.rawQuestionStored -eq $false) "Navi unexpectedly stores raw questions."

Write-Host "[10/12] Navi audit records are queryable by administrator" -ForegroundColor Cyan
$audit = Invoke-RestMethod -Uri "$Base/admin/audit-events?action=NAVI_INTENT_RESOLVED&actorId=$($student.user.id)&limit=100" -Headers $SystemAdminHeaders
Assert-True ($audit.total -ge 4) "Expected student Navi audit events are missing."
$event = $audit.items | Select-Object -First 1
$eventDetail = Invoke-RestMethod -Uri "$Base/admin/audit-events/$($event.id)" -Headers $SystemAdminHeaders
Assert-True ($eventDetail.event.metadata.rawQuestionStored -eq $false) "Audit metadata says raw question was stored."
$serializedMetadata = $eventDetail.event.metadata | ConvertTo-Json -Depth 8
Assert-True (-not $serializedMetadata.Contains("tell me the weather on mars")) "Raw Navi question leaked into audit metadata."

Write-Host "[11/12] Resolve endpoint requires real bearer authentication" -ForegroundColor Cyan
try {
  Invoke-RestMethod -Method Post -Uri "$Base/navi/resolve" -ContentType "application/json" -Body (@{question="open help"}|ConvertTo-Json) | Out-Null
  Fail "Unauthenticated Navi request unexpectedly succeeded."
} catch {
  $status = $null
  if ($_.Exception.Response -and $_.Exception.Response.StatusCode) {
    try { $status = [int]$_.Exception.Response.StatusCode } catch {}
  }
  Assert-True ($status -eq 401) "Unauthenticated Navi request did not return HTTP 401."
}

Write-Host "[12/12] Final summary" -ForegroundColor Cyan
Write-Host "Student create route: $($create.target.route)"
Write-Host "Student progress route: $($progress.target.route)"
Write-Host "Admin review route: $($review.target.route)"
Write-Host "Worker task route: $($tasks.target.route)"
Write-Host "Student privileged intent outcome: $($blocked.outcome)"
Write-Host "Unknown-topic outcome: $($fallback.outcome)"
Write-Host "Navi audit events for student: $($audit.total)"

Write-Host ""
Write-Host "STEP 10 PASSED" -ForegroundColor Green
Write-Host "local intent classifier -> role whitelist -> user-confirmed navigation -> fallback -> privacy-safe audit completed successfully."
