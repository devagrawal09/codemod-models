import { existsSync, mkdirSync, lstatSync, readdirSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { migrateFixture, run } from "./built-fixture.mjs";

// Explicit preinstalled input for isolated smoke tests, not a production migration path.
export function useInstalledModules(dir, side) {
  const modules = process.env[side === "next" ? "NEXT_TEST_NODE_MODULES" : "START_TEST_NODE_MODULES"];
  if (!modules) return false;
  const target = join(dir, "node_modules");
  if (side === "next") {
    // Turbopack rejects dependencies outside its project. Its pinned pnpm tree
    // is placed under this fixture with hardlinks, but React peers must share
    // one resolved filename, not merely identical inode contents.
    run(dir, "cp", ["-al", modules, target]);
    const nextModule = realpathSync(join(target, "next"));
    for (const name of ["react", "react-dom"]) {
      const peer = join(dirname(nextModule), name);
      const direct = join(target, name);
      if (peer !== direct && existsSync(peer)) {
        rmSync(direct, { force: true, recursive: true });
        symlinkSync(realpathSync(peer), direct);
      }
    }
  } else {
    mkdirSync(target, { recursive: true });
    const vite = realpathSync(join(modules, "vite"));
    const pnpm = vite.indexOf("/.pnpm/");
    const store = pnpm < 0 ? null : vite.slice(0, pnpm + "/.pnpm".length);
    if (store) run(dir, "cp", ["-al", store, join(target, ".pnpm")]);
    const link = (source, destination) => {
      const physical = realpathSync(source);
      const prefix = store + "/";
      const placed = store && physical.startsWith(prefix) ? join(target, ".pnpm", physical.slice(prefix.length)) : physical;
      symlinkSync(relative(dirname(destination), placed), destination);
    };
    for (const name of readdirSync(modules)) {
      if (name.startsWith(".")) continue;
      const source = join(modules, name);
      if (name.startsWith("@") && lstatSync(source).isDirectory()) {
        mkdirSync(join(target, name), { recursive: true });
        for (const scoped of readdirSync(source)) link(join(source, scoped), join(target, name, scoped));
      } else link(source, join(target, name));
    }
  }
  return true;
}

export function migrateWithOptionalOfflineModules(dir, installed) {
  if (!installed) return migrateFixture(dir);
  const workflow = fileURLToPath(new URL("../../", import.meta.url));
  const cli = process.env.CODEMOD_CLI ?? fileURLToPath(new URL("../../../../node_modules/.bin/codemod", import.meta.url));
  run(dir, cli, ["workflow", "run", "-w", workflow, "-t", dir, "--param", "install=false", "--param", "finalize=false", "--allow-dirty", "--no-interactive", "--disable-analytics"]);
}
