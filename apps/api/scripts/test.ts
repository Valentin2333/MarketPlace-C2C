import { existsSync } from "node:fs";
import path from "node:path";
import { apiDir, binPath, runNode } from "./nodeBin.js";

const hasDatabase =
  Boolean(process.env.DATABASE_URL) ||
  existsSync(path.join(apiDir, ".env.test"));

if (!hasDatabase) {
  console.log(
    [
      "@marketplace/api: skipping the API tests, they need a Postgres database.",
      "DATABASE_URL is not set and apps/api/.env.test does not exist.",
      "",
      "Run them against a throwaway local Postgres 16 instead:",
      "  pnpm --filter @marketplace/api test:local",
    ].join("\n"),
  );
} else {
  process.exitCode = await runNode([
    binPath("vitest", "vitest"),
    "run",
    ...process.argv.slice(2),
  ]);
}
