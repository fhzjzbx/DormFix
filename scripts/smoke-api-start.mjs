import { spawn } from "node:child_process";
import { createServer } from "node:net";

async function findAvailablePort() {
  const server = createServer();
  await new Promise((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(0, "127.0.0.1", resolveListen);
  });
  const address = server.address();
  await new Promise((resolveClose, rejectClose) =>
    server.close((error) => (error ? rejectClose(error) : resolveClose())),
  );
  if (!address || typeof address === "string") {
    throw new Error("Could not allocate a local port for the API startup test.");
  }
  return address.port;
}

const port = await findAvailablePort();
const baseUrl = `http://127.0.0.1:${port}`;
const output = [];

const child = spawn(process.execPath, ["apps/api/dist/server.js"], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    API_PORT: String(port),
    OPERATIONS_SCAN_ENABLED: "false",
  },
  stdio: ["ignore", "pipe", "pipe"],
});

child.stdout.on("data", (chunk) => output.push(chunk.toString()));
child.stderr.on("data", (chunk) => output.push(chunk.toString()));

const delay = (milliseconds) =>
  new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));

async function stopChild() {
  if (child.exitCode !== null) return;
  child.kill("SIGTERM");

  await Promise.race([new Promise((resolveExit) => child.once("exit", resolveExit)), delay(3000)]);

  if (child.exitCode === null) child.kill("SIGKILL");
}

async function waitForApi() {
  const deadline = Date.now() + 8000;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Production API exited with code ${child.exitCode}.`);
    }

    try {
      const response = await fetch(baseUrl);
      if (!response.ok) {
        throw new Error(`Production API root returned HTTP ${response.status}.`);
      }

      const body = await response.json();
      if (body?.name !== "DormFix API" || body?.health !== "/api/health") {
        throw new Error("Production API root returned an unexpected payload.");
      }

      return;
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("Production API")) throw error;
      await delay(150);
    }
  }

  throw new Error("Production API did not become ready within 8 seconds.");
}

try {
  await waitForApi();
  console.log("PRODUCTION API STARTUP PASSED");
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  if (output.length > 0) console.error(output.join(""));
  process.exitCode = 1;
} finally {
  await stopChild();
}
