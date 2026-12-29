import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";
import { inventory, pkg, root } from "./suite-plan.mjs";

const code = /\.(?:[cm]?[jt]sx?)$/;
const git = (...args) => execFileSync("git", ["-c", "gc.auto=0", "-c", "maintenance.auto=false", ...args], { cwd: root, encoding: "utf8" });
const split = (text) => text.split("\0").filter(Boolean);
const under = (path, dir) => path.startsWith(`${dir}/`);

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", "registry", "fixtures"].includes(entry.name)) return [];
      return sourceFiles(path);
    }
    return code.test(entry.name) ? [path] : [];
  });
}

function dependencies(file, files) {
  const source = readFileSync(file, "utf8");
  const imports = ts.preProcessFile(source, true, true).importedFiles.map((ref) => ref.fileName);
  // Workflows and tested generated modules are also loaded via file URLs.
  for (const [, url] of source.matchAll(/\bnew\s+URL\(["'](\.[^"']+)["']\s*,\s*import\.meta\.url\)/g)) imports.push(url);
  const linked = [];
  for (const reference of imports.filter((name) => name.startsWith("."))) {
    const path = resolve(dirname(file), reference);
    const bare = path.replace(code, "");
    const search = [path, ...[".ts", ".tsx", ".mts", ".mjs", ".js", ".cjs"].flatMap((ext) => [bare + ext, join(bare, `index${ext}`)])];
    const match = search.find((candidate) => files.has(candidate));
    if (match) linked.push(match);
  }
  return linked;
}

export function changedSelection(base) {
  const reference = git("rev-parse", "--verify", "--end-of-options", `${base}^{commit}`).trim();
  const paths = [...new Set([
    ...split(git("diff", "--no-renames", "--name-only", "-z", reference, "--")),
    ...split(git("ls-files", "--others", "--exclude-standard", "-z", "--")),
  ])];
  if (!paths.length) return { fallback: "no changed files" };
  const files = new Set(sourceFiles(pkg));
  const changed = paths.map((path) => join(root, path));
  if (changed.some((path) => !files.has(path) || !existsSync(path) || !statSync(path).isFile())) {
    return { fallback: "a change is outside the known package import graph" };
  }
  if (changed.some((path) => under(path, join(pkg, "tests/tools")) || path === join(pkg, "stand-ins.generated.ts"))) {
    // Tools can discover fixtures, invoke subprocesses or change which cases
    // run. The generated blob can carry arbitrary source changes of its own.
    return { fallback: "test tooling or generated embedding changed" };
  }
  const surface = new Set(inventory().filter((case_) => !case_.opt || case_.opt === "font-browser").map((case_) => join(pkg, "tests", case_.file)));
  const graph = new Map();
  const link = (consumer, input) => {
    if (!graph.has(input)) graph.set(input, new Set());
    graph.get(input).add(consumer);
  };
  for (const file of files) for (const input of dependencies(file, files)) link(file, input);
  // The build-time embed is a text map, not a set of TS imports. The harness
  // passes the workflow as a filename to codemod/testing, not an ESM import.
  const embed = join(pkg, "stand-ins.generated.ts");
  for (const file of files) if (under(file, join(pkg, "stand-ins"))) link(embed, file);
  link(join(pkg, "tests/harness.ts"), join(pkg, "workflow.ts"));
  const selected = new Set();
  for (const path of changed) {
    const queue = [[path]];
    const seen = new Set();
    let found = false;
    while (queue.length) {
      const route = queue.shift();
      const last = route.at(-1);
      if (seen.has(last)) continue;
      seen.add(last);
      if (surface.has(last)) {
        selected.add(relative(pkg, last));
        found = true;
      }
      for (const parent of graph.get(last) ?? []) queue.push([...route, parent]);
    }
    if (!found) return { fallback: `no default witness for ${relative(root, path)}` };
  }
  return { files: [...selected].sort(), changes: paths.sort() };
}
