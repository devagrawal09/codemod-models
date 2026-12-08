import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const CLI = process.env.CODEMOD_BIN ?? "";

export function run(workflow: string, fixture: string) {
  const here = fileURLToPath(new URL(".", import.meta.url));
  const home = mkdtempSync(join(tmpdir(), "opensk-model-test-"));
  try {
    const env = { ...process.env, RUSTUP_HOME: process.env.RUSTUP_HOME ?? join(homedir(), ".rustup"), CARGO_HOME: process.env.CARGO_HOME ?? join(homedir(), ".cargo"), HOME: home, XDG_DATA_HOME: join(home, "data"), XDG_CONFIG_HOME: join(home, "config"), XDG_CACHE_HOME: join(home, "cache"), XDG_STATE_HOME: join(home, "state"), CODEMOD_RUN_STORE_DIR: join(home, "runs"), DO_NOT_TRACK: "1", DISABLE_ANALYTICS: "1", CODEMOD_LAUNCHER: "0", CI: "1", NO_COLOR: "1" };
    const args = ["--disable-analytics", "workflow", "run", "-w", join(here, workflow), "--target", join(here, fixture), "--dry-run", "--no-interactive", "--format", "jsonl"];
    const result = spawnSync(CLI, args, { env, encoding: "utf8" });
    if (result.status !== 0) throw new Error(`workflow exited ${result.status}: ${result.error ?? result.stderr}`);
    const finished = result.stdout.split("\n").filter(Boolean).map((line) => JSON.parse(line)).find((event) => event.event === "run_finished");
    if (!finished) throw new Error("workflow did not finish");
    return finished.output;
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}
