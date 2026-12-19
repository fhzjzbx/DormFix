DormFix Step 4 PowerShell 5.1 encoding fix

Replace:
  D:\DormFix\scripts\test-step4.ps1
with:
  scripts\test-step4.ps1

This version is ASCII-only to avoid Windows PowerShell 5.1 mis-decoding UTF-8 source files that contain Chinese string literals.

Then run:
  cd D:\DormFix
  npm run test:step4

No database reset, migration, seed, or npm install is required for this fix.
