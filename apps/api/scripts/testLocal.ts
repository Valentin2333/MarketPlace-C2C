import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import EmbeddedPostgres from "embedded-postgres";

const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(apiDir, "package.json"));

const DB_NAME = "marketplace_test";
const DB_USER = "postgres";
const DB_PASSWORD = "postgres";

const CI_ENV: Record<string, string> = {
  PORT: "4001",
  FRONTEND_ORIGIN: "http://localhost:5173",
  JWT_SECRET: "test-secret-only-used-in-tests",
  GMAIL_USER: "test@example.com",
  GMAIL_CLIENT_ID: "dummy",
  GMAIL_CLIENT_SECRET: "dummy",
  GMAIL_REFRESH_TOKEN: "dummy",
  R2_ACCOUNT_ID: "dummy",
  R2_ACCESS_KEY_ID: "dummy",
  R2_SECRET_ACCESS_KEY: "dummy",
  R2_BUCKET_NAME: "dummy",
  R2_PUBLIC_URL: "https://pub-dummy.r2.dev",
  GOOGLE_CLIENT_ID: "dummy-google-verification-is-mocked-in-tests",
  TURNSTILE_SECRET_KEY: "",
};

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => {
        if (address && typeof address === "object") resolve(address.port);
        else reject(new Error("Could not determine a free port"));
      });
    });
  });
}

function binPath(pkg: string, bin: string): string {
  const manifestPath = require.resolve(`${pkg}/package.json`);
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
    bin?: string | Record<string, string>;
  };
  const rel =
    typeof manifest.bin === "string" ? manifest.bin : manifest.bin?.[bin];
  if (!rel) throw new Error(`${pkg} has no "${bin}" bin`);
  return path.join(path.dirname(manifestPath), rel);
}

function run(
  label: string,
  args: string[],
  env: NodeJS.ProcessEnv,
): Promise<number> {
  return new Promise((resolve, reject) => {
    console.log(`\n[test:local] ${label}`);
    const child = spawn(process.execPath, args, {
      cwd: apiDir,
      env,
      stdio: "inherit",
    });
    child.on("error", reject);
    child.on("exit", (code, signal) => resolve(signal ? 1 : (code ?? 1)));
  });
}

async function main(): Promise<number> {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), "marketplace-pg-"));
  const port = await freePort();
  const postgresLog: string[] = [];

  const pg = new EmbeddedPostgres({
    databaseDir: path.join(tempRoot, "data"),
    port,
    user: DB_USER,
    password: DB_PASSWORD,
    persistent: false,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    postgresFlags: ["-c", "fsync=off", "-c", "synchronous_commit=off"],
    onLog: (message) => postgresLog.push(String(message)),
    onError: (error) => postgresLog.push(String(error)),
  });

  let started = false;
  const cleanup = async (): Promise<void> => {
    if (started) {
      started = false;
      await pg.stop().catch((error: unknown) => {
        console.error("[test:local] Could not stop Postgres:", error);
      });
    }
    await rm(tempRoot, { recursive: true, force: true });
  };

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      void cleanup().finally(() => process.exit(130));
    });
  }

  try {
    console.log(`[test:local] Starting PostgreSQL 16 on 127.0.0.1:${port}`);
    await pg.initialise();
    await pg.start();
    started = true;
    await pg.createDatabase(DB_NAME);

    const { NODE_ENV: _nodeEnv, ...inheritedEnv } = process.env;
    const env: NodeJS.ProcessEnv = {
      ...inheritedEnv,
      ...CI_ENV,
      DATABASE_URL: `postgresql://${DB_USER}:${DB_PASSWORD}@127.0.0.1:${port}/${DB_NAME}?sslmode=disable`,
    };
    const migrateCode = await run(
      "Running migrations (migrate:test)",
      [binPath("tsx", "tsx"), "scripts/migrateTest.ts"],
      env,
    );
    if (migrateCode !== 0) return migrateCode;

    return await run(
      "Running vitest",
      [binPath("vitest", "vitest"), "run", ...process.argv.slice(2)],
      env,
    );
  } catch (error) {
    console.error("[test:local] Failed:", error);
    if (postgresLog.length > 0) {
      console.error(`[test:local] Postgres log:\n${postgresLog.join("\n")}`);
    }
    return 1;
  } finally {
    await cleanup();
  }
}

process.exitCode = await main();
