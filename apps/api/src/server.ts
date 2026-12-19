import { app } from "./app";
import { prisma } from "./config/database";
import { env } from "./config/env";
import { startOperationsWorker, stopOperationsWorker } from "./workers/operations.worker";

const server = app.listen(env.apiPort, () => {
  console.log(`DormFix API listening on http://localhost:${env.apiPort}`);
  console.log(`Health check: http://localhost:${env.apiPort}/api/health`);
  startOperationsWorker();
});

async function shutdown(signal: string) {
  console.log(`\nReceived ${signal}. Shutting down DormFix API...`);

  stopOperationsWorker();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
