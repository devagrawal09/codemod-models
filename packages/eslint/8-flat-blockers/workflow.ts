// codemod run . : lists what blocks moving each ESLint 8 legacy config to flat
// config: configs that need running, custom parsers and processors, path
// extends, plugins and shareable configs whose installed eslint peer stops
// before 9 (or that aren't installed), package.json "eslintConfig", nested
// configs; and the /* eslint-env */ comments flat config ignores. Edits
// nothing. Built only on @codemod-models/eslint-8.
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { eslint, type ConfigBody, type LegacyConfig } from "@codemod-models/eslint-8";

type Kind = "needs-running" | "custom-parser" | "processor" | "path-extends" | "plugin-before-9" | "not-installed" | "package-json" | "nested";

interface Blocker {
  kind: Kind;
  detail: string;
}

const EXCLUDE = ["**/node_modules/**", "**/.git/**", "**/dist/**", "**/build/**", "**/coverage/**", "**/vendor/**", "**/*.d.ts"];

function blockersOf(c: LegacyConfig, es: ReturnType<typeof eslint>): Blocker[] {
  const out: Blocker[] = [];
  if (!c.static) out.push({ kind: "needs-running", detail: c.unreadable ?? "not static" });
  if (c.format === "package.json") out.push({ kind: "package-json", detail: 'package.json "eslintConfig" moves to eslint.config.js by hand' });
  if (c.dir !== ".") out.push({ kind: "nested", detail: `flat config has no cascade: ${c.dir}'s settings need a files-scoped object in the root config` });
  const packages = new Set<string>();
  const visit = (body: ConfigBody, where: string) => {
    if (body.parser && body.parser.kind !== "espree") out.push({ kind: "custom-parser", detail: `${where}parser ${body.parser.name}` });
    if (body.processor) out.push({ kind: "processor", detail: `${where}processor ${body.processor}` });
    for (const e of body.extends) {
      if (e.kind === "path") out.push({ kind: "path-extends", detail: `${where}extends ${e.name}` });
      if (e.package) packages.add(e.package);
    }
    for (const p of body.plugins) packages.add(p.package);
    body.overrides.forEach((o) => visit(o, `overrides[${o.files.join(", ")}] `));
  };
  if (c.config) visit(c.config, "");
  for (const name of [...packages].sort()) {
    const p = es.installedPackage(name, c.dir);
    if (p.version === null) out.push({ kind: "not-installed", detail: `${name} isn't in node_modules; its eslint peer is unknown` });
    else if (p.acceptsEslint9 === false) out.push({ kind: "plugin-before-9", detail: `${name}@${p.version} takes eslint ${p.eslintPeer}` });
  }
  return out;
}

export default async function main() {
  const configs = await step("What blocks each legacy config", () => {
    const es = eslint();
    const rows: { file: string; format: string; static: boolean; blockers: Blocker[] }[] = [];
    for (const file of es.findConfigFiles()) {
      let c: LegacyConfig;
      try {
        c = es.readConfig(file);
      } catch {
        continue; // not in an ESLint 8 package
      }
      rows.push({ file, format: c.format, static: c.static, blockers: blockersOf(c, es) });
    }
    return rows;
  });

  const env = await step(
    "eslint-env comments",
    forEachFile({ include: ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"], exclude: EXCLUDE }, (file) => {
      if (!file.text.includes("eslint-env")) return undefined;
      const es = eslint();
      try {
        es.projectOf(file.path);
      } catch {
        return undefined;
      }
      const root = parse(file, { language: /\.[cm]?ts$/.test(file.path) ? "typescript" : "tsx" }).root();
      const found = es.findInlineComments(root).filter((c) => c.kind === "eslint-env");
      return found.length ? { file: file.path, comments: found.map((c) => ({ line: c.node.range().start.line + 1, envs: c.names })) } : undefined;
    }),
  );

  return {
    configs,
    blocked: configs.filter((c) => c.blockers.length).length,
    envComments: env.outputs,
  };
}
