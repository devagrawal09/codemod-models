/**
 * codemod run . : moves simple CommonJS `.js` files to ES modules, all or nothing per file. First it flags every
 * relative `require()` (in JavaScript, JSX and TypeScript files) of a file it is about to move; then it moves the
 * `.js` files; then, for each package.json without a `"type"` whose `.js` files are all ESM now and where nothing
 * was flagged, it sets `"type": "module"`.
 */
import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { packageScopeOf, syntaxOf } from "@codemod-models/js-modules-1";
import { convertFile, EXCLUDED_DIRS, flagCallers, isCandidate, setModuleType, willConvert } from "./src/index.ts";

const EXCLUDE = ["**/node_modules/**", "**/dist/**", "**/build/**", "**/.git/**"];

const under = (dir: string, path: string) => !dir || path.startsWith(dir + "/");
const dirOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));

export default async function main() {
  const flagged = await step(
    "Flag callers of the files about to move",
    forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"], exclude: [...EXCLUDE, "**/*.d.ts", "**/*.d.mts", "**/*.d.cts"] }, (file) => {
      if (!/require/.test(file.text ?? "")) return undefined;
      const root = parse(file, { language: /\.(ts|mts|cts)$/.test(file.path) ? "typescript" : "tsx" }).root();
      const result = flagCallers(root, file.path, willConvert);
      commitChanges(result.changes);
      return result.targets.length ? { file: file.path, targets: result.targets } : undefined;
    }),
  );
  const callers = flagged.outputs.filter((o): o is { file: string; targets: string[] } => !!o);

  const moved = await step(
    "Move CommonJS files to ESM",
    forEachFile({ include: ["**/*.js"], exclude: EXCLUDE, language: "tsx" }, (file) => {
      const result = convertFile(parse(file).root());
      commitChanges(result.changes);
      if (result.converted) return { file: file.path, converted: true as const, reason: null };
      return result.reason ? { file: file.path, converted: false as const, reason: result.reason } : undefined;
    }),
  );
  const rows = moved.outputs.filter((o) => !!o).map((o) => ({ file: o!.file, converted: o!.converted, reason: o!.reason as string | null }));
  const converted = rows.filter((r) => r.converted).map((r) => r.file);

  const typed = await step("Set \"type\": \"module\" where every .js file is ESM", () => {
    const manifests = files.list("**/package.json").filter((p) => !p.split("/").some((part) => EXCLUDED_DIRS.has(part)));
    const packageDirs = manifests.map(dirOf);
    const ready: string[] = [];
    for (const manifest of manifests) {
      const dir = dirOf(manifest);
      if (!converted.some((f) => under(dir, f))) continue;
      if (packageScopeOf(manifest).type !== null) continue;
      if (callers.some((c) => under(dir, c.file))) continue;
      const owned = (path: string) => under(dir, path) && !packageDirs.some((d) => d !== dir && under(dir, d) && under(d, path));
      const all = files.list(dir ? `${dir}/**/*` : "**/*").filter((p) => owned(p) && !p.split("/").some((part) => EXCLUDED_DIRS.has(part)));
      if (all.some((p) => /\.tsx?$/.test(p) && !/\.d\.ts$/.test(p))) continue;
      const scripts = all.filter(isCandidate);
      const esm = scripts.every((p) => {
        const syntax = syntaxOf(parse("tsx", files.read(p)).root());
        return syntax.esm && !syntax.commonjs;
      });
      if (esm) ready.push(manifest);
    }
    return ready;
  });

  if (typed.length) await step(
    "Add \"type\": \"module\"",
    forEachFile({ include: [...typed], language: "json" }, (file) => {
      const edit = setModuleType(parse(file).root());
      if (edit) commitChanges([edit]);
    }),
  );

  return {
    converted,
    callers,
    leftForYou: rows.filter((r) => r.reason).map((r) => ({ file: r.file, reason: r.reason! })),
    packages: [...typed],
  };
}
