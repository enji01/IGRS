import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

async function waitForUrl(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.status < 500) {
        return;
      }
    } catch {
      // Server not ready yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function stopChild(child) {
  if (!child || child.killed) {
    return;
  }
  try {
    child.kill("SIGKILL");
  } catch {
    // Ignore already-exited child.
  }
}

async function main() {
  const buildIdPath = path.resolve(process.cwd(), ".next", "BUILD_ID");
  if (!existsSync(buildIdPath)) {
    throw new Error(
      "Missing .next/BUILD_ID. Run `npm run build` inside frontend/ before `npm run test:e2e`.",
    );
  }

  const mockServer = spawn(
    process.execPath,
    ["e2e/mock-laravel-server.mjs"],
    { stdio: "ignore" },
  );

  const nextServer = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-p", "3100", "-H", "127.0.0.1"],
    {
      stdio: "ignore",
      env: {
        ...process.env,
        LARAVEL_API_URL: "http://127.0.0.1:4010",
      },
    },
  );

  let exitCode = 1;
  try {
    await waitForUrl("http://127.0.0.1:4010/api/v1/health", 15_000);
    await waitForUrl("http://127.0.0.1:3100", 30_000);

    exitCode = await new Promise((resolve) => {
      const pw = spawn(
        process.execPath,
        ["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2)],
        {
          stdio: "inherit",
          env: {
            ...process.env,
            LARAVEL_API_URL: "http://127.0.0.1:4010",
            PW_EXTERNAL_SERVERS: "1",
          },
        },
      );
      pw.on("exit", (code) => resolve(code ?? 1));
    });
  } finally {
    stopChild(nextServer);
    stopChild(mockServer);
  }

  process.exit(exitCode);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
