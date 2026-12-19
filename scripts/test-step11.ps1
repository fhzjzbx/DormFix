$ErrorActionPreference = "Stop"
$Api = "http://localhost:3000/api"
$Web = "http://localhost:5173"
$Password = "DormFix123!"

function Assert-True([bool]$Condition, [string]$Message) {
  if (-not $Condition) { throw "ASSERTION FAILED: $Message" }
}
function Login([string]$Email) {
  return Invoke-RestMethod -Method Post -Uri "$Api/auth/login" -ContentType "application/json" -Body (@{ email=$Email; password=$Password } | ConvertTo-Json)
}
function Headers($Session) { return @{ Authorization = "Bearer $($Session.accessToken)" } }

Write-Host "[1/10] API health" -ForegroundColor Cyan
$health = Invoke-RestMethod "$Api/health"
Assert-True ($health.status -eq "ok") "API health must be ok."

Write-Host "[2/10] Frontend root is reachable" -ForegroundColor Cyan
$webRoot = Invoke-WebRequest -UseBasicParsing "$Web/"
Assert-True ($webRoot.StatusCode -eq 200) "Vite frontend must return HTTP 200."

Write-Host "[3/10] Login four UI roles" -ForegroundColor Cyan
$student = Login "student1@dormfix.local"
$admin = Login "admin1@dormfix.local"
$systemAdmin = Login "system.admin@dormfix.local"
$worker = Login "worker.wang@dormfix.local"
Assert-True ($student.user.role -eq "STUDENT") "Student role mismatch."
Assert-True ($admin.user.role -eq "HOUSING_ADMIN") "Admin role mismatch."
Assert-True ($systemAdmin.user.role -eq "SYSTEM_ADMIN") "System administrator role mismatch."
Assert-True ($worker.user.role -eq "MAINTENANCE_WORKER") "Worker role mismatch."

Write-Host "[4/10] Student UI data endpoints" -ForegroundColor Cyan
$form = Invoke-RestMethod -Headers (Headers $student) "$Api/reference/student-form"
$mine = Invoke-RestMethod -Headers (Headers $student) "$Api/requests/mine"
Assert-True ($null -ne $form.occupancy.room.id) "Student form context needs an active room."
Assert-True ($null -ne $mine.requests) "Student request list endpoint must return requests."
if ($mine.requests.Count -gt 0) {
  $detail = Invoke-RestMethod -Headers (Headers $student) "$Api/requests/$($mine.requests[0].id)"
  Assert-True ($detail.request.requesterId -eq $student.user.id) "Student detail endpoint must return own request only."
}

Write-Host "[5/10] Administrator UI data endpoints" -ForegroundColor Cyan
$adminRequests = Invoke-RestMethod -Headers (Headers $admin) "$Api/admin/requests"
$workOrders = Invoke-RestMethod -Headers (Headers $admin) "$Api/admin/work-orders"
Assert-True ($null -ne $adminRequests.requests) "Admin request list missing."
Assert-True ($null -ne $workOrders.workOrders) "Admin WorkOrder list missing."
$systemAdminRequests = Invoke-RestMethod -Headers (Headers $systemAdmin) "$Api/admin/requests"
$systemAdminWorkOrders = Invoke-RestMethod -Headers (Headers $systemAdmin) "$Api/admin/work-orders"
Assert-True ($null -ne $systemAdminRequests.requests) "System administrator request list missing."
Assert-True ($null -ne $systemAdminWorkOrders.workOrders) "System administrator WorkOrder list missing."

Write-Host "[6/10] Worker UI task endpoint" -ForegroundColor Cyan
$tasks = Invoke-RestMethod -Headers (Headers $worker) "$Api/worker/tasks"
Assert-True ($null -ne $tasks.tasks) "Worker tasks endpoint missing."

Write-Host "[7/10] Notification center endpoint" -ForegroundColor Cyan
$notifications = Invoke-RestMethod -Headers (Headers $student) "$Api/notifications?limit=10"
Assert-True ($null -ne $notifications.items) "Notification center must return items."

Write-Host "[8/10] Navi returns a route used by React Router" -ForegroundColor Cyan
$navi = Invoke-RestMethod -Method Post -Headers (Headers $student) -Uri "$Api/navi/resolve" -ContentType "application/json" -Body (@{ question="show my repair progress"; currentRoute="/student/dashboard" } | ConvertTo-Json)
Assert-True ($navi.outcome -eq "NAVIGATE") "Navi should resolve the student request route."
Assert-True ($navi.target.route -eq "/student/requests") "Navi route contract changed unexpectedly."

Write-Host "[9/10] Client-side routes receive Vite fallback" -ForegroundColor Cyan
foreach ($route in @("/login","/student/dashboard","/admin/dashboard","/worker/dashboard")) {
  $response = Invoke-WebRequest -UseBasicParsing "$Web$route"
  Assert-True ($response.StatusCode -eq 200) "Frontend route $route must return HTTP 200 from Vite."
}

Write-Host "[10/10] Role protection remains enforced by API" -ForegroundColor Cyan
$blocked = $false
try {
  Invoke-RestMethod -Headers (Headers $student) "$Api/admin/work-orders" | Out-Null
} catch {
  if ($_.Exception.Response.StatusCode.value__ -eq 403) { $blocked = $true } else { throw }
}
Assert-True $blocked "Student must remain blocked from admin API even if a UI route is typed manually."

Write-Host ""
Write-Host "STEP 11 PASSED" -ForegroundColor Green
Write-Host "React shell -> real login -> role dashboards -> request/work-order/task data -> notifications -> Navi route contract completed successfully."
