// Pydantic 1 → 2 for every Python project whose manifests declare pydantic
// 1: rewrites Pydantic 1's moved, removed and changed APIs (keeping their
// behaviour), moves the result off Pydantic 2's deprecated APIs, bumps
// pydantic to >=2,<3 (adding pydantic-settings where BaseSettings is used),
// and returns what is left for a person, file by file.
import { parse } from "codemod/ast-grep";
import { files as targetFiles } from "codemod/files";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { allRequirements } from "@codemod-models/pydantic-1";
import { pydantic as pydantic2 } from "@codemod-models/pydantic-2";

import { bumpManifest, migrate } from "./src/index.ts";

const EXCLUDE = ["**/.venv/**", "**/venv/**", "**/site-packages/**", "**/node_modules/**", "**/.tox/**", "**/build/**", "**/dist/**"];
// Kept here, not imported from src, because the workflow body uses it outside a step.
const MANIFEST_GLOBS = ["pyproject.toml", "setup.py", "setup.cfg", "Pipfile", "requirements*.txt", "requirements*.in", "requirements/*.txt", "requirements/*.in"];
const LOCKFILES = ["poetry.lock", "uv.lock", "Pipfile.lock", "pdm.lock"];

export default async function main() {
  const { projects, declaring } = await step("Find projects on Pydantic 1", () => {
    const byDir = new Map<string, number[]>();
    for (const r of allRequirements("pydantic")) {
      const dir = r.file.includes("/") ? r.file.slice(0, r.file.lastIndexOf("/")).replace(/\/requirements$/, "") : ".";
      if (!byDir.has(dir)) byDir.set(dir, []);
      if (r.major !== null) byDir.get(dir)?.push(r.major);
    }
    return {
      projects: [...byDir].filter(([, majors]) => majors.includes(1) && !majors.some((m) => m >= 2)).map(([dir]) => dir),
      declaring: [...byDir.keys()],
    };
  });
  if (!projects.length) return { projects, leftForYou: [] };
  const python = { include: projects.map((dir) => under(dir, "**/*.py")), exclude: EXCLUDE, language: "python" };

  const rewritten = await step("Rewrite Pydantic 1 APIs", forEachFile(python, (file) => {
    // A nested project with its own pydantic may be on another major.
    if (!projects.includes(owner(declaring, file.path) ?? "")) return undefined;
    const root = parse(file).root();
    const { edits, manual, settings } = migrate(root);
    commitChanges(edits);
    const left = manual.map((m) => `${file.path}:${m.node.range().start.line + 1}: ${m.api}: ${m.reason}`);
    return left.length || settings ? { left, settings: settings ? owner(declaring, file.path) : null } : undefined;
  }));

  const deprecated = await step("Move off Pydantic 2's deprecated APIs", forEachFile(python, (file) => {
    if (!projects.includes(owner(declaring, file.path) ?? "")) return undefined;
    const root = parse(file).root();
    // The manifests still declare pydantic 1 until the last step.
    const { findDeprecated, replaceDeprecated } = pydantic2({ checkVersion: false });
    const left = findDeprecated(root).filter((d) => !d.fixable).map((d) => `${file.path}:${d.node.range().start.line + 1}: ${d.api}: ${(d.reason ?? "").replace(/^\S+:\d+: /, "")}`);
    commitChanges(replaceDeprecated(root));
    return left.length ? left : undefined;
  }));

  const settings = [...new Set(rewritten.outputs.map((o) => o.settings).filter((d): d is string => !!d))];
  const bumped = await step("Bump pydantic to 2", forEachFile({ include: projects.flatMap((dir) => MANIFEST_GLOBS.map((g) => under(dir, g))), exclude: EXCLUDE }, (file) => {
    const { text, notes } = bumpManifest(file.path, file.text, { settings: settings.includes(owner(declaring, file.path) ?? "") });
    if (text !== null) file.write(text, { check: false });
    return notes.length ? notes : undefined;
  }));

  const locks = await step("Find lockfiles", () =>
    projects.flatMap((dir) => LOCKFILES.map((l) => under(dir, l)).filter((p) => targetFiles.exists(p)).map((p) => `${p}: update the lockfile for pydantic>=2,<3`)),
  );
  return {
    projects,
    leftForYou: [...rewritten.outputs.flatMap((o) => o.left), ...deprecated.outputs.flat(), ...bumped.outputs.flat(), ...locks],
  };
}

function under(dir: string, glob: string): string {
  return dir === "." ? glob : `${dir}/${glob}`;
}

/** The project a file belongs to: the deepest of `dirs` above it. */
function owner(dirs: readonly string[], path: string): string | undefined {
  return dirs.filter((dir) => dir === "." || path.startsWith(`${dir}/`)).sort((a, b) => b.length - a.length)[0];
}
