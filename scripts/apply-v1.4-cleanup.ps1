$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$PackageJsonPath = Join-Path $ProjectRoot "package.json"
if (-not (Test-Path $PackageJsonPath)) {
  throw "DormFix package.json was not found. Run this script from the extracted DormFix project."
}

$Package = Get-Content -Raw $PackageJsonPath | ConvertFrom-Json
if ($Package.name -ne "dormfix") {
  throw "Safety check failed: the target project is not DormFix."
}

$ObsoletePaths = @(
  "apps/api/src/middleware/upload.middleware.ts",
  "apps/api/src/modules/inventory",
  "apps/api/src/modules/occupancy",
  "apps/api/src/modules/staff-skill",
  "apps/web/src/app/providers.tsx",
  "apps/web/src/app/router.tsx",
  "apps/web/src/assets",
  "apps/web/src/features/dispatch",
  "apps/web/src/features/inventory",
  "apps/web/src/features/master-data",
  "apps/web/src/features/navi",
  "apps/web/src/features/repair-planning",
  "apps/web/src/features/request-detail",
  "apps/web/src/features/verification",
  "apps/web/src/features/work-orders",
  "apps/web/src/hooks",
  "apps/web/src/layouts",
  "apps/web/src/pages/admin",
  "apps/web/src/pages/student",
  "apps/web/src/pages/worker",
  "apps/web/src/services",
  "apps/web/src/utils",
  "apps/web/tests",
  "integrations",
  "packages/shared"
)

$Removed = 0
foreach ($RelativePath in $ObsoletePaths) {
  $Target = Join-Path $ProjectRoot $RelativePath
  if (Test-Path $Target) {
    Remove-Item -LiteralPath $Target -Recurse -Force
    Write-Host "Removed obsolete path: $RelativePath" -ForegroundColor DarkGray
    $Removed += 1
  }
}

Write-Host "DormFix 1.4 cleanup completed. Removed paths: $Removed" -ForegroundColor Green
