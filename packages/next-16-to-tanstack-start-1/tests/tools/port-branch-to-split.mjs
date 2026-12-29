// Run on a new local branch at the split cutover commit, not on B or S.
import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = fileURLToPath(new URL("../../", import.meta.url));
const run = (cmd, args, options = {}) => execFileSync(cmd, args, {
  cwd: pkg, maxBuffer: 64 * 1024 * 1024, ...options,
});
const git = (args, options) => run("git", args, options);
const text = args => git(args).toString().trim();
const check = (cmd, args, options) => run(cmd, args, { stdio: "inherit", ...options });
const node = process.execPath;
const require = (ok, message) => { if (!ok) throw new Error(message); };
const commit = ref => text(["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`]);

function port() {
  require(process.argv.length === 5,
    "Usage: node tests/tools/port-branch-to-split.mjs <monolith-branch B> <pre-split commit P> <split head S>");
  const [b, p, s] = process.argv.slice(2).map(commit);
  const root = text(["rev-parse", "--show-toplevel"]);
  const prefix = text(["rev-parse", "--show-prefix"]);
  const workflow = `${prefix}workflow.ts`;
  const modules = `${prefix}migration`;
  const tool = name => `${prefix}tests/tools/${name}`;
  const splitter = tool("split-workflow.mjs");
  const recipes = [tool("workflow-modules.json"), tool("workflow-pipeline.mjs")];
  const fromRoot = { cwd: root };
  const rootText = args => git(args, fromRoot).toString().trim();
  require(text(["symbolic-ref", "--short", "HEAD"]) && commit("HEAD") === s && b !== s && p !== s,
    "Start on a new local branch at S (git switch -c <port-branch> S).");
  git(["merge-base", "--is-ancestor", p, s]);
  const dirty = [[], ["--cached"]].flatMap(args =>
    git(["diff", ...args, "--name-only", "-z", "--"], fromRoot).toString().split("\0").filter(Boolean));
  require(dirty.every(path => recipes.includes(path)) && !rootText(["ls-files", "--others", "--exclude-standard"]) &&
    !rootText(["ls-files", "--unmerged"]),
    "Start clean; only edits to the manifest and extraction recipe are allowed.");
  for (const state of ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-apply", "rebase-merge", "sequencer"]) {
    require(!existsSync(resolve(pkg, text(["rev-parse", "--git-path", state]))),
      `Finish the current Git operation (${state}) before porting.`);
  }

  // Use the normal Git three-way merge on the monolith, without moving B.
  // If it conflicts, only the branch owner should resolve it on the monolith.
  let merged = b;
  const ancestor = run("git", ["merge-base", b, p]).toString().trim();
  if (ancestor !== p) {
    let tree;
    try {
      tree = text(["merge-tree", "--write-tree", b, p]);
    } catch (error) {
      process.stderr.write(error.stdout ?? "");
      throw new Error(`Merge P (${p}) into B on its monolith branch, resolve and commit the conflicts, then rerun with that merged B.`);
    }
    merged = text(["commit-tree", tree, "-p", b, "-p", p, "-m", `Port baseline: merge ${p} into ${b}`]);
  }
  console.log(`Monolith baseline: ${merged}`);

  const scratch = mkdtempSync(join(tmpdir(), "port-split-"));
  try {
    // First prove that P and S are the cutover pair. Use the original recipe
    // from S here; use the owner's amended recipe only for B's monolith.
    const archive = git(["archive", s, "--", workflow, modules, splitter, ...recipes], fromRoot);
    run("tar", ["-xf", "-", "-C", scratch], { input: archive });
    symlinkSync(join(root, "node_modules"), join(scratch, "node_modules"), "dir");
    const monolith = join(scratch, "monolith.ts");
    writeFileSync(monolith, git(["show", `${p}:${workflow}`]));
    run(node, [join(scratch, splitter), monolith]);
    for (const path of [workflow, modules]) {
      try {
        git(["diff", "--no-index", "--quiet", "--", join(root, path), join(scratch, path)]);
      } catch (error) {
        if (error.status !== 1) throw error;
        throw new Error("P does not regenerate S. Use the matching pre-split and split cutover commits.");
      }
    }

    for (const path of recipes) copyFileSync(join(root, path), join(scratch, path));
    writeFileSync(monolith, git(["show", `${merged}:${workflow}`]));
    check(node, [join(scratch, splitter), monolith]);

    const other = git(["diff", "--name-only", "-z", p, merged, "--", ".", `:(exclude)${workflow}`], fromRoot)
      .toString().split("\0").filter(Boolean);
    require(other.every(path => path !== modules && !path.startsWith(`${modules}/`) && path !== splitter && !recipes.includes(path)),
      "B already edits the split modules or splitter. Only monolithic branches can be ported.");
    const patch = git(["diff", "--binary", p, merged, "--", ".", `:(exclude)${workflow}`], fromRoot);
    if (patch.length) {
      // Check the rest of B's changes against S in a private index before
      // writing anything. Conflicts here are ordinary non-workflow conflicts.
      const index = { cwd: root, env: { ...process.env, GIT_INDEX_FILE: join(scratch, "index") } };
      git(["read-tree", s], index);
      check("git", ["apply", "--3way", "--cached", "-"], { ...index, input: patch, stdio: ["pipe", "inherit", "inherit"] });
      const delta = git(["diff", "--cached", "--binary", s], index);
      if (delta.length) git(["apply", "--index", "-"], { ...fromRoot, input: delta });
    }

    copyFileSync(join(scratch, workflow), join(root, workflow));
    cpSync(join(scratch, modules), join(root, modules), { recursive: true });
    git(["add", "--", workflow, modules, ...recipes], fromRoot);
    check(node, [join(root, splitter)]);
    git(["diff", "--exit-code"], fromRoot);
    check(node, ["--test", "tests/workflow-layers.test.ts"]);
    check("npm", ["run", "typecheck"]);
    check(node, ["tests/tools/compare-workflow-output.mjs", merged]);
    git(["diff", "--exit-code"], fromRoot);
    git(["diff", "--cached", "--check"], fromRoot);
    check("git", ["commit", "-m", `next→start: port ${b.slice(0, 12)} to the split workflow`,
      "-m", `Monolith baseline: ${merged}\nPre-split shared head: ${p}`], fromRoot);
    console.log(`Ported ${b} as ${commit("HEAD")} on ${s}. No branches were pushed.`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

try {
  port();
} catch (error) {
  console.error(`Port stopped: ${error.message}`);
  process.exitCode = 1;
}
