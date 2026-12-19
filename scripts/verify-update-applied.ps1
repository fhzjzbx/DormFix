$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot

function Require-Text([string]$Path, [string]$Pattern, [string]$Message) {
    $FullPath = Join-Path $ProjectRoot $Path
    if (-not (Test-Path $FullPath)) {
        throw "$Message Missing file: $Path"
    }

    $Content = Get-Content -Raw $FullPath
    if ($Content -notmatch $Pattern) {
        throw "$Message Check failed in: $Path"
    }
}

Require-Text "scripts/test-final-e2e.ps1" "four role logins" "The four-role final test was not applied."
Require-Text "scripts/test-final-e2e.ps1" "system\.admin@dormfix\.local" "The SYSTEM_ADMIN final-test assertion was not applied."
Require-Text "prisma/seed/index.ts" "system\.admin@dormfix\.local" "The SYSTEM_ADMIN seed account was not applied."
Require-Text "package.json" '"verify"' "The cross-platform verify command was not applied."
Require-Text "package.json" '"version": "1\.4\.0"' "The 1.4 release files were not applied."
Require-Text "apps/api/package.json" "esbuild src/server\.ts" "The production API build fix was not applied."
Require-Text "apps/api/src/modules/dispatch/dispatch.service.ts" "WORK_ORDER_DISPATCH_CONFLICT" "The dispatch concurrency fix was not applied."
Require-Text "apps/api/src/modules/integration/integration.routes.ts" "requireRole\(UserRole\.SYSTEM_ADMIN\)" "The SYSTEM_ADMIN integration boundary was not applied."
Require-Text "scripts/test-final-e2e.ps1" "second active assignment" "The duplicate-assignment regression assertion was not applied."

$RequiredFiles = @(
    "apps/api/src/modules/repair-planning/duration-learning.ts",
    "apps/api/src/utils/time-zone.ts",
    "apps/api/tests/unit/duration-learning.test.ts",
    "apps/api/tests/unit/time-zone.test.ts",
    "apps/api/tests/unit/login-rate-limiter.test.ts",
    "apps/api/tests/unit/unique-number.test.ts",
    "apps/api/tests/integration/active-assignment.integration.test.ts",
    "prisma/migrations/20261215140000_active_assignment_guard/migration.sql",
    ".github/workflows/ci.yml",
    "docs/HANDOFF.md",
    "docs/FINAL_SUBMISSION_AND_DEFENSE_GUIDE.md"
)

foreach ($Path in $RequiredFiles) {
    if (-not (Test-Path (Join-Path $ProjectRoot $Path))) {
        throw "The update is incomplete. Missing file: $Path"
    }
}

Write-Host "DORMFIX UPDATE APPLIED" -ForegroundColor Green
Write-Host "Project root: $ProjectRoot"
Write-Host "Final E2E script: four role logins"
Write-Host "SYSTEM_ADMIN boundaries, database concurrency guard, security, tests, CI and frontend refactor are present."
