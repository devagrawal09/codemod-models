import type { SgNode, SgRoot } from "codemod/ast-grep";
import { semver } from "codemod/deps";
import { cargoMajor, dependencyOn, manifestOf } from "./cargo.ts";
import { fileOf } from "./syntax.ts";

const checked = new WeakSet<SgRoot>();

/**
 * Throws unless `node`'s file is in a crate written for Axum 0.8: the
 * version Cargo.lock installs for the crate's `axum` requirement (its own,
 * or the workspace's), else the lowest version the requirement accepts.
 * Checked once per file.
 */
export function checkMajor(node: SgNode): void {
  const root = node.getRoot();
  if (checked.has(root)) return;
  const file = fileOf(node);
  const skip = "pass axum({ checkVersion: false }) to read it anyway";
  const manifest = manifestOf(file);
  if (!manifest) throw new Error(`${file}: no Cargo.toml with a [package] above it, so its axum version is unknown; ${skip}`);
  const dep = dependencyOn(manifest, "axum");
  if (!dep) throw new Error(`${file}: ${manifest} does not depend on axum, so its version is unknown; ${skip}`);
  const version = dep.installed ?? (dep.requirement ? semver.minVersion(dep.requirement, { ecosystem: "cargo" }) : null);
  if (cargoMajor(version ?? "") !== "0.8") {
    const declared = dep.requirement ?? (dep.workspace ? "workspace = true" : "no version");
    throw new Error(`${file}: this model reads Axum 0.8, but ${manifest} declares axum ${declared}${dep.installed ? ` (${dep.installed} installed)` : ""}; ${skip}`);
  }
  checked.add(root);
}
