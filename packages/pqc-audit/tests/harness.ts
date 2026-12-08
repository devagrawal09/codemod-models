import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The 2.1 CLI the tests run: set `CODEMOD_BIN` to it. Without it the tests are skipped. */
export const CLI = process.env.CODEMOD_BIN ?? "";

/** Runs a workflow on a folder of this package's tests with the CLI, in a throwaway HOME, and returns its output. */
export function run(workflow: string, target: string, params: Record<string, string> = {}, toolchainEnv: NodeJS.ProcessEnv = {}, apply = false): any {
  const here = fileURLToPath(new URL(".", import.meta.url));
  const home = mkdtempSync(join(tmpdir(), "codemod-models-"));
  const env = { ...process.env, RUSTUP_HOME: process.env.RUSTUP_HOME ?? join(homedir(), ".rustup"), CARGO_HOME: process.env.CARGO_HOME ?? join(homedir(), ".cargo"), ...toolchainEnv, HOME: home, XDG_DATA_HOME: join(home, "data"), XDG_CONFIG_HOME: join(home, "config"), XDG_CACHE_HOME: join(home, "cache"), XDG_STATE_HOME: join(home, "state"), CODEMOD_RUN_STORE_DIR: join(home, "runs"), DO_NOT_TRACK: "1", DISABLE_ANALYTICS: "1", CODEMOD_LAUNCHER: "0", CI: "1", NO_COLOR: "1", HUSKY: "0" };
  const args = ["--disable-analytics", "workflow", "run", "-w", join(here, workflow), "--target", resolve(here, target), ...(apply ? ["--allow-dirty"] : ["--dry-run"]), "--no-interactive", "--format", "jsonl"];
  for (const [key, value] of Object.entries(params)) args.push("--param", `${key}=${value}`);
  const result = spawnSync(CLI, args, { env, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  // The workflow prints its summary with console.log: keep only the JSON event lines.
  const events = result.stdout.split("\n").filter((line) => line.startsWith("{")).flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
  const finished = events.find((event) => event.event === "run_finished");
  if (result.status !== 0 || !finished) throw new Error(`workflow failed (exit ${result.status}): ${result.stderr.slice(-2000)}${JSON.stringify(events.at(-1) ?? {}).slice(0, 2000)}`);
  return finished.output;
}

/** A JSON file of this package's tests. */
export const json = (name: string): any => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
