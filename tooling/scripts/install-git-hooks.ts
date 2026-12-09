import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

const isSet = (value: string | undefined): boolean =>
  Boolean(value) && value !== "0" && value !== "false";

function lefthookBin(): string {
  const require = createRequire(path.join(repoRoot, "package.json"));
  const manifestPath = require.resolve("lefthook/package.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
    bin: Record<string, string>;
  };
  const bin = manifest.bin.lefthook;
  if (!bin) throw new Error("lefthook has no bin entry");
  return path.join(path.dirname(manifestPath), bin);
}

function install(): void {
  if (isSet(process.env.CI)) {
    console.log("Git hooks: skipped in CI.");
    return;
  }
  if (process.env.LEFTHOOK !== undefined && !isSet(process.env.LEFTHOOK)) {
    console.log("Git hooks: skipped because LEFTHOOK is disabled.");
    return;
  }
  if (!existsSync(path.join(repoRoot, ".git"))) {
    console.log("Git hooks: skipped, not a git checkout.");
    return;
  }
  const result = spawnSync(process.execPath, [lefthookBin(), "install"], {
    cwd: repoRoot,
    stdio: "inherit",
  });
  if (result.status !== 0) {
    console.warn(
      "Git hooks: `lefthook install` failed. Run `pnpm exec lefthook install`.",
    );
  }
}

try {
  install();
} catch (error) {
  console.warn("Git hooks: not installed.", error);
}
