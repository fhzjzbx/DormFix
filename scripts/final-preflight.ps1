$ErrorActionPreference = "Stop"

function Run-Step([string]$Label, [scriptblock]$Action) {
  Write-Host "`n== $Label ==" -ForegroundColor Cyan
  & $Action
}

Write-Host "DormFix final preflight" -ForegroundColor Green
Write-Host "Working directory: $(Get-Location)"

if (-not (Test-Path "./package.json")) {
  throw "Run this command from the DormFix project root."
}
if (-not (Test-Path "./.env")) {
  throw ".env is missing. Copy .env.example to .env and review the values first."
}

Run-Step "Node and npm versions" {
  node --version
  npm --version
}

Run-Step "PostgreSQL container status" {
  docker compose ps postgres
}

Run-Step "Prisma schema validation" {
  npm run db:validate
}

Run-Step "Prisma Client generation" {
  npm run db:generate
}

Run-Step "TypeScript typecheck" {
  npm run typecheck
}

Run-Step "Unit tests" {
  npm run test:unit
}

Run-Step "Production build" {
  npm run build
}

Run-Step "Production API startup smoke test" {
  npm run test:api-start
}

Write-Host "`nFINAL PREFLIGHT PASSED" -ForegroundColor Green
Write-Host "Next: npm run dev, then open another PowerShell window and run npm run test:final"
