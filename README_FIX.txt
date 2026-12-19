DormFix Step 12 test assertion fix

Cause:
The API already returns the new duplicate candidate, but the PowerShell assertion used a pipeline + Count expression that can be fragile when PowerShell unwraps a single object. Previous failed runs also leave similarly titled records, which makes visual inspection confusing.

Changes:
- Gives every Step 12 run a unique RunId in the request titles.
- Freezes the newly created request id/requestNo as plain strings.
- Uses array membership (-contains) instead of Where-Object(...).Count -eq 1.
- Prints the expected id/requestNo only if the assertion still fails.
- Reuses frozen ids for later review/link steps.

No database migration or seed is needed.
