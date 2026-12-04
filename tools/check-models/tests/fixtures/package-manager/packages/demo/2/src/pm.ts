import { shell, shell as run } from "codemod/workflow";
import { createFile, files } from "codemod/files";
import type { WorkflowFile } from "codemod/workflow";
/** Package manager calls. */
export function tasks() {
  const tool = "npm";
  return [
    shell`pnpm install`,
    shell("npx tsc --noEmit"),
    shell({ allowFailure: true })`yarn --version`,
    shell`${tool} ci`,
    run`bun install`,
    shell`git status`,
  ];
}
/** Reads a lockfile. */
export const lock = () => files.read("pnpm-lock.yaml");
/** Edits package.json as text. */
export function bump(file: WorkflowFile) {
  const pkg = JSON.parse(files.read("package.json"));
  pkg.version = "2.0.0";
  file.write(JSON.stringify(pkg, null, 2));
}
/** Only reads package.json. */
export function deps() {
  const pkg = JSON.parse(files.read("package.json"));
  return Object.keys(pkg.dependencies ?? {});
}
/** Reads package-manager config. */
export const npmrc = () => files.read(".npmrc");
/** A path that only looks like one. */
export const notConfig = () => files.read("docs/my.npmrc.md");
/** Edits the manifest through a helper, path by name. */
export function migrate(app: { manifest: string }) {
  const pkg = JSON.parse(files.read(app.manifest));
  return createFile(app.manifest, JSON.stringify(rename(pkg), null, 2));
}
/** A detection list: names only, checked for presence. */
const LOCKFILES = ["pnpm-lock.yaml", "yarn.lock", "bun.lockb"];
/** Which package manager, by lockfile presence. */
export const which = () => LOCKFILES.find((f) => files.exists(f));
/** Presence only. */
export const hasNpmrc = () => files.exists(".npmrc");
/** A name that flows into a read. */
export function readLock() {
  const lock = "yarn.lock";
  return files.read(lock);
}
/** A helper that returns a new object. */
function rename(pkg: { name: string }) {
  return { ...pkg, name: "x" };
}
