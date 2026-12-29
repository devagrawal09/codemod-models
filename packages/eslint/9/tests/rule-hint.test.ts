import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

test("rule hints read only a matching, literal final config layer", async () => {
  const route = "src/routes/example.tsx";
  const rule = '"react/jsx-sort-props"';
  const value = '["error", { callbacksLast: true }]';
  const rules = `{ ${rule}: ${value} }`;
  const layer = `{ files: ["**/*.tsx"], rules: ${rules} }`;
  const direct = `import presets from "some-config";
    export default [presets.base, ...presets.recommended, {
      files: ["**/*.{js,jsx,ts,tsx}"],
      ignores: ["**/dist/**", "**/package.json", "src/lib/skip.ts"],
      rules: ${rules},
    }];`;
  const binding = `import compat from "some-compat";
    import fix from "some-fix";
    const settings = [...fix(compat.extends("base")), {
      files: ["**/*.ts"], rules: { ${rule}: "off" },
    }];
    export default settings;`;
  const cases: [string, string, string, string | null][] = [
    ["opaque imported entries before a literal layer", direct, route, value],
    ["literal const with an opaque earlier call spread", binding, "src/routes/example.ts", '"off"'],
    ["matching TSX-only selector", `export default [${layer}];`, route, value],
    ["TSX path is out of TS-only scope", binding, route, null],
    ["no files key means no restriction from this layer", `export default [{ rules: ${rules} }];`, route, value],
    ["only the exact configured path is ignored", direct, "src/lib/nested/skip.ts", value],
    ["ignores match a nested directory", direct, "src/routes/dist/example.ts", null],
    ["ignores match an exact file", direct, "src/lib/skip.ts", null],
    ["ignores match a basename at any depth", `export default [{ ignores: ["**/skip.ts"], rules: ${rules} }];`, "src/lib/skip.ts", null],
    ["directory ignore does not match a substring", direct, "src/routes/mydist/example.ts", value],
    ["last layer is opaque", `export default [${layer}, other];`, route, null],
    ["last layer is spread", `export default [${layer}, ...others];`, route, null],
    ["last literal lacks the rule", `export default [${layer}, { rules: {} }];`, route, null],
    ["conditional export", `export default flag ? [${layer}] : [];`, route, null],
    ["conditional layer", `export default [flag ? ${layer} : {}];`, route, null],
    ["mutable config", `let config = [${layer}]; export default config;`, route, null],
    ["mutated config member", `const config = [${layer}]; config[0].files = []; export default config;`, route, null],
    ["config escapes as shorthand", `const config = [${layer}]; consume({ config }); export default config;`, route, null],
    ["config can be read dynamically", `const config = [${layer}]; eval(code); export default config;`, route, null],
    ["duplicate export", `export default [${layer}]; export { other as default } from "other";`, route, null],
    ["duplicate namespace export", `export default [${layer}]; export * as default from "other";`, route, null],
    ["duplicate layer property", `export default [{ rules: {}, rules: ${rules} }];`, route, null],
    ["duplicate rule", `export default [{ rules: { ${rule}: "off", ${rule}: ${value} } }];`, route, null],
    ["spread in layer", `export default [{ ...other, rules: ${rules} }];`, route, null],
    ["spread in rules", `export default [{ rules: { ...other, ${rule}: ${value} } }];`, route, null],
    ["layer uses basePath", `export default [{ basePath: "src", rules: ${rules} }];`, route, null],
    ["layer uses extends", `export default [{ extends: [other], rules: ${rules} }];`, route, null],
    ["unsupported files selector", `export default [{ files: ["src/**/*.tsx"], rules: ${rules} }];`, route, null],
    ["nested selector array", `export default [{ files: [["**/*.tsx"]], rules: ${rules} }];`, route, null],
    ["files has an array hole", `export default [{ files: [, "**/*.tsx"], rules: ${rules} }];`, route, null],
    ["config has a trailing array hole", `export default [${layer},,];`, route, null],
    ["incomplete config", `export default [${layer}`, route, null],
    ["opaque ignores", `export default [{ ignores: excluded, rules: ${rules} }];`, route, null],
    ["complex literal ignore", `export default [{ ignores: ["!**/dist/**"], rules: ${rules} }];`, route, null],
  ];
  const dir = mkdtempSync(join(import.meta.dirname, ".flat-"));
  try {
    const workflow = join(dir, "workflow.ts");
    writeFileSync(workflow, `import { step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { finalRuleHint } from "../../src/index.ts";
export default async function main() { return step("read", () => {
  return ${JSON.stringify(cases.map(([, source, path]) => [source, path]))}.map(([text, path]) => {
    const root = parse({ path: "eslint.config.mjs", text }).root();
    const hint = finalRuleHint(root, ${rule});
    return hint?.appliesTo(path) ? hint.value.text() : null;
  });
}); }`);
    writeFileSync(join(dir, "codemod.yaml"), 'schema_version: "1.0"\nname: flat-rule-hint\nversion: 0.0.0\nengine: "2.2"\nworkflow: workflow.ts\n');
    const result = await runWorkflow(workflow, { target: { "index.js": "" }, host: "quickjs" });
    assert.equal(result.status, "succeeded", result.steps.at(-1)?.error ?? result.error);
    const hints = result.steps.at(-1)!.result as (string | null)[];
    for (const [i, [label, , , expected]] of cases.entries()) assert.equal(hints[i], expected, label);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
