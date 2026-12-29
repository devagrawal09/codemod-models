#!/usr/bin/env node
// Stage what the Codemod Registry gets, in a directory outside this repo: the workflow and the
// files it imports, with registry/codemod.yaml and registry/README.md as the package's manifest
// and page. `codemod publish <dir>` then bundles workflow.ts with the models it imports (copied
// into node_modules, which publish leaves out of the upload) and uploads the rest. Tests,
// fixtures, internal docs and this package's development manifest stay out. PUBLISH.md has the
// whole procedure; tests/registry-bundle.test.ts checks the upload.
//
//   node tests/tools/stage-registry.mjs [dir]   (default: <tmp>/next-to-tanstack-start-<version>)
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = fileURLToPath(new URL("../..", import.meta.url));
const repo = resolve(pkg, "../..");
const manifest = readFileSync(join(pkg, "registry/codemod.yaml"), "utf8");
const field = (name) => new RegExp(`^${name}:\\s*"([^"]+)"`, "m").exec(manifest)?.[1];
const name = field("name");
const version = field("version");
if (!name || !version) throw new Error("registry/codemod.yaml needs a quoted name and version");

const out = resolve(process.argv[2] ?? join(tmpdir(), `${name}-${version}`));
// Inside the repo, publish would apply the repo's .gitignore files to the staged files.
const inside = (child, parent) => !relative(parent, child).startsWith("..") && !relative(parent, child).startsWith(sep);
if (inside(realpathOrSelf(out), realpathSync(repo))) throw new Error(`stage outside the repository, not in ${out}`);

// What package.json ships, less the development manifest, README.md (registry/README.md replaces
// it), MULTIPLE-DOCUMENTS.md and stand-ins/ (stand-ins.generated.ts embeds it). EXTENDING.md and
// GAPS.md stay: the report's workflow options point at EXTENDING.md.
const { files } = JSON.parse(readFileSync(join(pkg, "package.json"), "utf8"));
const LEFT_OUT = new Set(["codemod.yaml", "README.md", "MULTIPLE-DOCUMENTS.md", "stand-ins"]);
const sources = files.filter((file) => !LEFT_OUT.has(file));

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const file of sources) cpSync(join(pkg, file), join(out, file), { recursive: true });
cpSync(join(pkg, "registry/codemod.yaml"), join(out, "codemod.yaml"));
cpSync(join(pkg, "registry/README.md"), join(out, "README.md"));
writeFileSync(join(out, "package.json"), `${JSON.stringify({ name, version, private: true, type: "module" }, null, 2)}\n`);
// For the bundler only: publish never uploads node_modules. Copies, not links: the bundle's
// region comments name each module by its real path from here, which must not leave this directory.
// A flat staging tree must not silently replace one model’s dependency with another’s.
// Walk the declaring package's ancestors, not the workflow's, including non-hoisted installs.
function installedAt(dir, name) {
  if (!/^(?:@[\w.-]+\/)?[\w-][\w.-]*$/.test(name)) throw new Error(`Invalid dependency name: ${name}`);
  for (let parent = dir; ; parent = dirname(parent)) {
    const path = join(parent, "node_modules", name);
    if (existsSync(path)) return realpathSync(path);
    if (dirname(parent) === parent) throw new Error(`Missing dependency ${name} from ${dir}`);
  }
}
const seen = new Map();
(function copyModels(manifestDir) {
  const { dependencies = {} } = JSON.parse(readFileSync(join(manifestDir, "package.json"), "utf8"));
  for (const dep of Object.keys(dependencies)) {
    if (manifestDir === pkg && !dep.startsWith("@codemod-models/")) continue;
    const from = installedAt(manifestDir, dep);
    if (seen.has(dep)) {
      if (seen.get(dep) !== from) {
        const describe = dir => `${dir} (${JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).version})`;
        throw new Error(`Conflicting installations of ${dep}: ${describe(seen.get(dep))} and ${describe(from)}`);
      }
      continue;
    }
    seen.set(dep, from);
    cpSync(from, join(out, "node_modules", dep), {
      recursive: true,
      filter: (path) => !/(^|\/)(node_modules|tests|docs|\.[^/]+)$/.test(relative(from, path)),
    });
    copyModels(from);
  }
})(pkg);

const staged = [];
(function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else staged.push(relative(out, path));
  }
})(out);
console.log(`Staged ${name}@${version}: ${staged.length} files in ${out}`);
console.log(`Publish it with: npx codemod@latest publish ${out}`);

function realpathOrSelf(path) {
  for (let dir = path; ; dir = dirname(dir)) {
    if (existsSync(dir)) return join(realpathSync(dir), relative(dir, path));
    if (dirname(dir) === dir) return path;
  }
}
