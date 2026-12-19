import { env } from "../config/env";
import { defaultOperationalScanInput } from "../modules/operations/operations.schema";
import { scanOperationalExceptions } from "../modules/operations/operations.service";

let timer: NodeJS.Timeout | undefined;
let running = false;

async function runScan() {
  if (running) return;
  running = true;
  try {
    const result = await scanOperationalExceptions(null, defaultOperationalScanInput());
    if (result.createdAlerts > 0) {
      console.log(
        `[operations-worker] detected ${result.issueCount} issue(s), created ${result.createdAlerts} new alert(s).`,
      );
    }
  } catch (error) {
    console.error("[operations-worker] scan failed", error);
  } finally {
    running = false;
  }
}

export function startOperationsWorker() {
  if (!env.operationsScanEnabled || timer) return;
  const intervalMs = env.operationsScanIntervalMinutes * 60_000;
  console.log(
    `[operations-worker] enabled; interval=${env.operationsScanIntervalMinutes} minute(s).`,
  );
  void runScan();
  timer = setInterval(() => void runScan(), intervalMs);
}

export function stopOperationsWorker() {
  if (timer) clearInterval(timer);
  timer = undefined;
}
