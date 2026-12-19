$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "=== DormFix Step 1 Setup ===" -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js is not installed. Install Node.js 26 LTS, then run this script again."
}

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    throw "npm is not available. Reinstall Node.js with npm included."
}

$NodeVersion = node --version
$NpmVersion = npm --version
Write-Host "Node: $NodeVersion"
Write-Host "npm : $NpmVersion"

if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "Created .env from .env.example" -ForegroundColor Green
} else {
    Write-Host ".env already exists; preserving configured values." -ForegroundColor DarkGray
}

node ./scripts/sync-env.mjs

Write-Host "Installing npm dependencies..." -ForegroundColor Cyan
npm install

if (Get-Command docker -ErrorAction SilentlyContinue) {
    Write-Host "Starting PostgreSQL 18 container..." -ForegroundColor Cyan
    docker compose up -d postgres
} else {
    Write-Warning "Docker was not found. PostgreSQL was not started. Install Docker Desktop or configure DATABASE_URL to an existing PostgreSQL server."
}

Write-Host "Generating Prisma Client..." -ForegroundColor Cyan
npm run db:generate

Write-Host "Validating Prisma configuration..." -ForegroundColor Cyan
npm run db:validate

Write-Host ""
Write-Host "DormFix Step 1 setup completed." -ForegroundColor Green
Write-Host "Run: npm run dev"
Write-Host "Web: http://localhost:5173"
Write-Host "API: http://localhost:3000/api/health"
