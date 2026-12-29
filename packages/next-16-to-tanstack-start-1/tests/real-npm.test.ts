// The run as a user makes it: the published codemod CLI on a Git checkout, with real npm. Downloads
// the app's dependencies (Next.js, then TanStack Start), so it runs only with NEXT_TO_START_REAL=1:
//   NEXT_TO_START_REAL=1 node --test tests/real-npm.test.ts
// What the fakes in finalize-shell.test.ts can't show: the CLI's dirty-tree check on a retry, and
// whether the lockfile the run leaves passes a real frozen install.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";

import { LAYOUT, PAGE } from "./harness.ts";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const CLI = join(PACKAGE, "..", "..", "node_modules", ".bin", "codemod");
const skip = process.env.NEXT_TO_START_REAL ? false : "downloads packages: set NEXT_TO_START_REAL=1 to run it";

function sh(cwd: string, command: string, args: string[]) {
  const r = spawnSync(command, args, { cwd, encoding: "utf8", env: { ...process.env, CI: "1" } });
  return { status: r.status, out: `${r.stdout}\n${r.stderr}` };
}

const codemod = (cwd: string, ...args: string[]) =>
  sh(cwd, CLI, ["workflow", "run", "-w", PACKAGE, "-t", ".", "--no-interactive", ...args]);

test("on a Git checkout with real npm: the lockfile passes a frozen install, and a retry on the written tree needs --allow-dirty, then finishes", { skip, timeout: 900_000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "next-to-start-real-"));
  try {
    const npm = execFileSync("npm", ["--version"], { encoding: "utf8" }).trim();
    const files: Record<string, string> = {
      "package.json": JSON.stringify({ name: "real", private: true, type: "module", packageManager: `npm@${npm}`, scripts: { build: "next build" }, dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" } }, null, 2),
      ".gitignore": "node_modules\n.output\n",
      "app/layout.tsx": LAYOUT,
      "app/page.tsx": PAGE,
    };
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    assert.equal(sh(dir, "npm", ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"]).status, 0);
    for (const args of [["init", "-q"], ["add", "-A"], ["-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-qm", "next app"]])
      assert.equal(sh(dir, "git", args).status, 0);

    const first = codemod(dir);
    assert.equal(first.status, 0, first.out.slice(-3000));
    const marker = JSON.parse(readFileSync(join(dir, "src/start/migration.json"), "utf8"));
    assert.equal(marker.finalized, true);
    // The lockfile the run refreshed is one a real frozen install accepts.
    const ci = sh(dir, "npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"]);
    assert.equal(ci.status, 0, ci.out.slice(-2000));
    assert.doesNotThrow(() => JSON.parse(readFileSync(join(dir, "package.json"), "utf8")));

    // As an interrupted finalize leaves it: written, not finalized. The CLI refuses the dirty tree...
    writeFileSync(join(dir, "src/start/migration.json"), readFileSync(join(dir, "src/start/migration.json"), "utf8").replace('"finalized": true', '"finalized": false'));
    const refused = codemod(dir);
    assert.notEqual(refused.status, 0);
    assert.match(refused.out, /uncommitted changes.*--allow-dirty/s);
    // ...and with --allow-dirty, as the failure message says, the retry only finalizes.
    const retry = codemod(dir, "--allow-dirty");
    assert.equal(retry.status, 0, retry.out.slice(-3000));
    assert.match(retry.out, /finalizedOnly|Finished finalizing/);
    assert.equal(JSON.parse(readFileSync(join(dir, "src/start/migration.json"), "utf8")).finalized, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
