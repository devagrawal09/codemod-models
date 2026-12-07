// codemod run . : moves Axum 0.7 code to 0.8. It rewrites the Rust files
// first, while Cargo.toml still declares 0.7, then bumps the manifests.
import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { manifestOf, workspaceManifestOf } from "@codemod-models/axum-0.7";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { findFindings, migrateFile, migrateManifest, NO_NEEDS, onAxum07, type ManifestNeeds } from "./src/index.ts";

const RUST = { include: ["**/*.rs"], exclude: ["**/target/**"] };

export default async function main({ params }: { params: { exactOptional?: string | boolean } }) {
  const options = { exactOptional: params?.exactOptional === true || params?.exactOptional === "true" };

  const migrated = await step(
    "Migrate Axum 0.7 code to 0.8",
    forEachFile(RUST, (file) => {
      if (!onAxum07(file.path)) return undefined;
      const root = parse(file, { language: "rust" }).root();
      // What no helper rewrites, read before the edits.
      const findings = findFindings(root, options).map((f) => `${f.kind}: ${f.message}`);
      for (const finding of findings) console.warn(finding);
      const { changes, needs } = migrateFile(root, options);
      commitChanges(changes);
      return { file: file.path, findings, needs };
    }),
  );

  await step("Bump Axum crates in Cargo.toml", () => {
    const byManifest = new Map<string, ManifestNeeds>();
    for (const output of migrated.outputs) {
      if (!output) continue;
      const manifest = manifestOf(output.file)!;
      const needs = byManifest.get(manifest) ?? { ...NO_NEEDS };
      byManifest.set(manifest, {
        axumExtra: needs.axumExtra || output.needs.axumExtra,
        multipart: needs.multipart || output.needs.multipart,
        asyncTrait: needs.asyncTrait || output.needs.asyncTrait,
        asyncTraitUnused: false,
      });
    }
    // A workspace's [workspace.dependencies] versions move too.
    for (const manifest of [...byManifest.keys()]) {
      const workspace = workspaceManifestOf(manifest);
      if (workspace && !byManifest.has(workspace)) byManifest.set(workspace, { ...NO_NEEDS });
    }
    for (const [manifest, needs] of byManifest) {
      const dir = manifest.includes("/") ? manifest.slice(0, manifest.lastIndexOf("/") + 1) : "";
      const sources = files.list(`${dir}**/*.rs`).filter((f) => !f.includes("/target/") && !f.startsWith("target/"));
      const asyncTraitUnused = !sources.some((f) => files.read(f).includes("async_trait"));
      const next = migrateManifest(files.read(manifest), { ...needs, asyncTraitUnused });
      if (next !== null) commitChanges([parse({ path: manifest, text: files.read(manifest) }).root().replace(next)]);
    }
  });

  return { leftForYou: migrated.outputs.flatMap((o) => o?.findings ?? []) };
}

