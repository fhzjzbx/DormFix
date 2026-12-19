$ErrorActionPreference = "Stop"
$Api = "http://localhost:3000/api"
$Password = "DormFix123!"
$RunId = [Guid]::NewGuid().ToString("N").Substring(0,8).ToUpperInvariant()

function Assert-True([bool]$Condition, [string]$Message) {
  if (-not $Condition) { throw "ASSERTION FAILED: $Message" }
}
function Login([string]$Email) {
  return Invoke-RestMethod -Method Post -Uri "$Api/auth/login" -ContentType "application/json" -Body (@{ email=$Email; password=$Password } | ConvertTo-Json)
}
function Headers($Session) { return @{ Authorization = "Bearer $($Session.accessToken)" } }
function Invoke-Json([string]$Method,[string]$Uri,$Session,$Body=$null) {
  if ($null -eq $Body) { return Invoke-RestMethod -Method $Method -Uri $Uri -Headers (Headers $Session) }
  return Invoke-RestMethod -Method $Method -Uri $Uri -Headers (Headers $Session) -ContentType "application/json" -Body ($Body | ConvertTo-Json -Depth 30)
}

Write-Host "[1/13] Health check and login" -ForegroundColor Cyan
$health = Invoke-RestMethod "$Api/health"
Assert-True ($health.status -eq "ok") "API health must be ok."
$student = Login "student1@dormfix.local"
$admin = Login "admin1@dormfix.local"

Write-Host "[2/13] Load student context and choose public-area repair type" -ForegroundColor Cyan
$context = Invoke-Json GET "$Api/reference/student-form" $student
Assert-True ($context.publicAreas.Count -gt 0) "At least one public area is required."
$area = $context.publicAreas | Select-Object -First 1
$category = $context.categories | Where-Object { $_.repairTypes.Count -gt 0 } | Select-Object -First 1
$type = $category.repairTypes | Select-Object -First 1
Assert-True ($null -ne $type.id) "Repair type missing."

$preferredStart = [DateTime]::UtcNow.Date.AddDays(1).AddHours(9)
$preferredEnd = $preferredStart.AddHours(3)
function New-PublicRequest([string]$Title) {
  return Invoke-Json POST "$Api/requests" $student @{
    publicAreaId=$area.id
    categoryId=$category.id
    repairTypeId=$type.id
    title=$Title
    description="Step 12 public-area duplicate and evidence test."
    reportedUrgency="MEDIUM"
    preferredStartAt=$preferredStart.ToString("o")
    preferredEndAt=$preferredEnd.ToString("o")
  }
}

Write-Host "[3/13] Create first public request and upload evidence" -ForegroundColor Cyan
$r1 = New-PublicRequest "Step 12 shared public-area issue A [$RunId]"
$r1Id = [string]$r1.request.id
$r1No = [string]$r1.request.requestNo
Assert-True (-not [string]::IsNullOrWhiteSpace($r1Id)) "First request id must be present."
Assert-True (-not [string]::IsNullOrWhiteSpace($r1No)) "First request number must be present."
# 1x1 PNG
$png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z8S8AAAAASUVORK5CYII="
$upload = Invoke-Json POST "$Api/attachments/request/$r1Id" $student @{
  originalName="step12-evidence.png"
  mimeType="image/png"
  base64Data=$png
  kind="REQUEST_EVIDENCE"
}
Assert-True ($null -ne $upload.attachment.id) "Attachment upload must return an id."
$detail1 = Invoke-Json GET "$Api/requests/$r1Id" $student
Assert-True ($detail1.request.attachments.Count -eq 1) "Request detail should expose one safe attachment metadata row."

Write-Host "[4/13] Download evidence through authenticated attachment route" -ForegroundColor Cyan
$tmp = Join-Path $env:TEMP "dormfix-step12-evidence.png"
Invoke-WebRequest -UseBasicParsing -Headers (Headers $student) -Uri "$Api/attachments/$($upload.attachment.id)" -OutFile $tmp | Out-Null
Assert-True ((Get-Item $tmp).Length -gt 0) "Downloaded attachment should not be empty."
Remove-Item $tmp -Force

Write-Host "[5/13] Duplicate candidate hint finds the existing public request" -ForegroundColor Cyan
$qArea = [Uri]::EscapeDataString([string]$area.id)
$qType = [Uri]::EscapeDataString([string]$type.id)
$duplicates = Invoke-Json GET "$Api/requests/duplicate-candidates?publicAreaId=$qArea&repairTypeId=$qType" $student
$candidateIds = @($duplicates.candidates | ForEach-Object { [string]$_.id })
$candidateNos = @($duplicates.candidates | ForEach-Object { [string]$_.requestNo })
$containsCurrentRequest = ($candidateIds -contains $r1Id) -or ($candidateNos -contains $r1No)
if (-not $containsCurrentRequest) {
  Write-Host "Expected current request:" -ForegroundColor Yellow
  Write-Host "  id=$r1Id requestNo=$r1No runId=$RunId" -ForegroundColor Yellow
  Write-Host "Duplicate candidates returned by API:" -ForegroundColor Yellow
  $duplicates.candidates | Select-Object id,requestNo,title,status,createdAt | Format-Table -AutoSize
}
Assert-True $containsCurrentRequest "Duplicate hint must contain the request created in this test run."

Write-Host "[6/13] Create second independent request for the same fault" -ForegroundColor Cyan
$r2 = New-PublicRequest "Step 12 shared public-area issue B [$RunId]"
$r2Id = [string]$r2.request.id
$r2No = [string]$r2.request.requestNo
Assert-True ($r2Id -ne $r1Id) "Requests must remain independent records."

Write-Host "[7/13] Administrator accepts both requests" -ForegroundColor Cyan
foreach ($requestId in @($r1Id,$r2Id)) {
  $reviewed = Invoke-Json PATCH "$Api/admin/requests/$requestId/review" $admin @{ decision="ACCEPT"; repairTypeId=$type.id; reason="Step 12 accepted for shared repair task." }
  Assert-True ($reviewed.request.status -eq "ACCEPTED") "Request must be ACCEPTED."
}

Write-Host "[8/13] Create one WorkOrder linked to both independent requests" -ForegroundColor Cyan
$created = Invoke-Json POST "$Api/admin/work-orders" $admin @{
  requestIds=@($r1Id,$r2Id)
  priority="MEDIUM"
  title="Step 12 shared public-area repair"
  description="Two independent reports are linked to one actual repair task."
  parts=@()
}
$workOrderId = $created.workOrder.id
Assert-True ($created.workOrder.requestLinks.Count -eq 2) "One WorkOrder must link both requests."
Assert-True ($created.workOrder.status -eq "CREATED") "Shared WorkOrder should start in CREATED."

Write-Host "[9/13] Add repair material requirement before dispatch" -ForegroundColor Cyan
$catalog = Invoke-Json GET "$Api/reference/parts" $admin
$part = $catalog.parts | Where-Object { $_.quantityAvailable -gt 0 } | Select-Object -First 1
Assert-True ($null -ne $part.id) "A stocked part is required for this test."
$planned = Invoke-Json PUT "$Api/admin/work-orders/$workOrderId/plan/parts" $admin @{
  parts=@(@{ partId=$part.id; quantityRequired=1; required=$true; notes="Step 12 material plan." })
}
Assert-True ($planned.requirements.Count -eq 1) "Repair plan should contain one part requirement."
Assert-True ($planned.partsReady -eq $true) "Selected stocked part should be ready."

Write-Host "[10/13] WorkOrder detail reflects linked requests and material plan" -ForegroundColor Cyan
$wo = Invoke-Json GET "$Api/admin/work-orders/$workOrderId" $admin
Assert-True ($wo.workOrder.requestLinks.Count -eq 2) "WorkOrder detail lost request links."
Assert-True ($wo.workOrder.partRequirements.Count -eq 1) "WorkOrder detail lost part requirement."
Assert-True ($wo.workOrder.repairPlan.partsReady -eq $true) "Repair plan partsReady should be true."

Write-Host "[11/13] Analytics summary is available to administrator" -ForegroundColor Cyan
$analytics = Invoke-Json GET "$Api/admin/analytics/summary" $admin
Assert-True ($analytics.summary.totals.requests -ge 2) "Analytics request total is invalid."
Assert-True ($analytics.summary.totals.workOrders -ge 1) "Analytics WorkOrder total is invalid."
Assert-True ($null -ne $analytics.summary.categoryCounts) "Analytics category distribution is missing."

Write-Host "[12/13] Student is blocked from administrator analytics" -ForegroundColor Cyan
$blocked = $false
try { Invoke-Json GET "$Api/admin/analytics/summary" $student | Out-Null } catch { if ($_.Exception.Response.StatusCode.value__ -eq 403) { $blocked=$true } else { throw } }
Assert-True $blocked "Student must be blocked from admin analytics."

Write-Host "[13/13] Final summary" -ForegroundColor Cyan
Write-Host "Request A: $r1No"
Write-Host "Request B: $r2No"
Write-Host "Shared WorkOrder: $($created.workOrder.workOrderNo)"
Write-Host "Attachment: $($upload.attachment.originalName)"
Write-Host "Planned part: $($part.name) x1"
Write-Host "Analytics WorkOrders: $($analytics.summary.totals.workOrders)"
Write-Host ""
Write-Host "STEP 12 PASSED" -ForegroundColor Green
Write-Host "evidence upload -> duplicate hint -> two requests/one WorkOrder -> material planning -> analytics -> authorization completed successfully."
