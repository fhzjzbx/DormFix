$ErrorActionPreference = "Stop"
$Base = "http://localhost:3000/api"
$Password = "DormFix123!"

function Fail([string]$Message) {
  Write-Host "FAILED: $Message" -ForegroundColor Red
  exit 1
}

function Login([string]$Email) {
  $body = @{ email = $Email; password = $Password } | ConvertTo-Json
  return Invoke-RestMethod -Method Post -Uri "$Base/auth/login" -ContentType "application/json" -Body $body
}

function Bearer([string]$Token) {
  return @{ Authorization = "Bearer $Token" }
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

Write-Host "[1/13] Health check" -ForegroundColor Cyan
$health = Invoke-RestMethod -Uri "$Base/health"
if ($health.status -ne "ok") { Fail "API health check failed." }

Write-Host "[2/13] Wrong password must be rejected" -ForegroundColor Cyan
Expect-HttpStatus { Invoke-RestMethod -Method Post -Uri "$Base/auth/login" -ContentType "application/json" -Body (@{email="student1@dormfix.local";password="wrong-password"}|ConvertTo-Json) } 401 "Wrong password"

Write-Host "[3/13] Student login and /me" -ForegroundColor Cyan
$student = Login "student1@dormfix.local"
if (-not $student.accessToken -or -not $student.refreshToken) { Fail "Student login did not return both tokens." }
$me = Invoke-RestMethod -Uri "$Base/auth/me" -Headers (Bearer $student.accessToken)
if ($me.role -ne "STUDENT") { Fail "Student role was not returned by /me." }

Write-Host "[4/13] Student may access student form context" -ForegroundColor Cyan
$form = Invoke-RestMethod -Uri "$Base/reference/student-form" -Headers (Bearer $student.accessToken)
if (-not $form) { Fail "Student form context is empty." }

Write-Host "[5/13] Role guard blocks student from admin integration API" -ForegroundColor Cyan
Expect-HttpStatus { Invoke-RestMethod -Uri "$Base/admin/integrations/overview" -Headers (Bearer $student.accessToken) } 403 "Student -> admin integration"

Write-Host "[6/13] Legacy x-user-email authentication is disabled" -ForegroundColor Cyan
Expect-HttpStatus { Invoke-RestMethod -Uri "$Base/reference/student-form" -Headers @{"x-user-email"="student1@dormfix.local"} } 401 "Legacy header auth"

Write-Host "[7/13] Refresh rotates both access and refresh tokens" -ForegroundColor Cyan
$refreshBody = @{ refreshToken = $student.refreshToken } | ConvertTo-Json
$rotated = Invoke-RestMethod -Method Post -Uri "$Base/auth/refresh" -ContentType "application/json" -Body $refreshBody
if ($rotated.accessToken -eq $student.accessToken) { Fail "Access token was not rotated." }
if ($rotated.refreshToken -eq $student.refreshToken) { Fail "Refresh token was not rotated." }

Write-Host "[8/13] Old access and refresh tokens are invalid after rotation" -ForegroundColor Cyan
Expect-HttpStatus { Invoke-RestMethod -Uri "$Base/auth/me" -Headers (Bearer $student.accessToken) } 401 "Old access token"
Expect-HttpStatus { Invoke-RestMethod -Method Post -Uri "$Base/auth/refresh" -ContentType "application/json" -Body $refreshBody } 401 "Old refresh token"
$me2 = Invoke-RestMethod -Uri "$Base/auth/me" -Headers (Bearer $rotated.accessToken)
if ($me2.email -ne "student1@dormfix.local") { Fail "Rotated access token is not usable." }

Write-Host "[9/13] Housing administrator is blocked from system integration" -ForegroundColor Cyan
$admin = Login "admin1@dormfix.local"
Expect-HttpStatus { Invoke-RestMethod -Uri "$Base/admin/integrations/overview" -Headers (Bearer $admin.accessToken) } 403 "Housing administrator -> system integration"

Write-Host "[10/13] System administrator has system routes but not housing workflow routes" -ForegroundColor Cyan
$systemAdmin = Login "system.admin@dormfix.local"
if ($systemAdmin.user.role -ne "SYSTEM_ADMIN") { Fail "System administrator role is wrong." }
$systemHeaders = Bearer $systemAdmin.accessToken
Invoke-RestMethod -Uri "$Base/admin/integrations/overview" -Headers $systemHeaders | Out-Null
Invoke-RestMethod -Uri "$Base/admin/audit-events?limit=1" -Headers $systemHeaders | Out-Null
Expect-HttpStatus { Invoke-RestMethod -Uri "$Base/admin/requests" -Headers $systemHeaders } 403 "System administrator -> request review"
Expect-HttpStatus { Invoke-RestMethod -Uri "$Base/admin/work-orders" -Headers $systemHeaders } 403 "System administrator -> work orders"
Invoke-RestMethod -Uri "$Base/reference/parts" -Headers $systemHeaders | Out-Null

Write-Host "[11/13] Worker login and worker-only route" -ForegroundColor Cyan
$worker = Login "worker.wang@dormfix.local"
$workerResponse = Invoke-WebRequest -UseBasicParsing -Uri "$Base/worker/tasks" -Headers (Bearer $worker.accessToken)
if ($workerResponse.StatusCode -ne 200) { Fail "Worker task API did not return HTTP 200." }

Write-Host "[12/13] Logout revokes current session immediately" -ForegroundColor Cyan
Invoke-RestMethod -Method Post -Uri "$Base/auth/logout" -Headers (Bearer $rotated.accessToken) | Out-Null
Expect-HttpStatus { Invoke-RestMethod -Uri "$Base/auth/me" -Headers (Bearer $rotated.accessToken) } 401 "Logged-out access token"

Write-Host "[13/13] Logout-all revokes administrator sessions" -ForegroundColor Cyan
$admin2 = Login "admin1@dormfix.local"
$result = Invoke-RestMethod -Method Post -Uri "$Base/auth/logout-all" -Headers (Bearer $admin.accessToken)
if ($result.revokedSessionCount -lt 1) { Fail "logout-all did not revoke any sessions." }
Expect-HttpStatus { Invoke-RestMethod -Uri "$Base/auth/me" -Headers (Bearer $admin2.accessToken) } 401 "Second admin session after logout-all"

Write-Host ""
Write-Host "STEP 8 PASSED" -ForegroundColor Green
Write-Host "password login -> bearer access -> role guard -> refresh rotation -> logout revocation completed successfully."
