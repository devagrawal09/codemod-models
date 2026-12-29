import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { generatedStyleOutcome, importSortOutcome, SORT_WRITTEN_IMPORTS, STYLE_NEW_STAND_INS } from "../sort-imports.ts";

test("uses the existing ESLint fix for imports only, on the existing write set", async () => {
  const workspace = path.resolve("fixture");
  const route = path.resolve(workspace, "routes/index.tsx");
  const manifest = path.join(workspace, "package.json");
  const linted: string[] = [];
  const lines: string[] = [];
  let applied = false;
  class ESLint {
    constructor(options: { cwd: string; fix: (diagnostic: { ruleId: string }) => boolean }) {
      assert.equal(options.cwd, workspace);
      assert.equal(options.fix({ ruleId: "simple-import-sort/imports" }), true);
      assert.equal(options.fix({ ruleId: "simple-import-sort/exports" }), false);
      assert.equal(options.fix({ ruleId: "react-hooks/set-state-in-effect" }), false);
    }
    lintText(text: string, { filePath }: { filePath: string }) {
      assert.equal(text, "original code");
      linted.push(filePath);
      return [{ output: "sorted code", filePath }];
    }
  }
  await runInNewContext(SORT_WRITTEN_IMPORTS, {
    process: { argv: ["node", ".", "routes/index.tsx", "routes/index.tsx", "deleted.ts", "../outside.ts"], cwd: () => workspace },
    console: { log: (line: string) => lines.push(line), warn: (message: string) => assert.fail(message) },
    require(name: string) {
      if (name === "node:fs") return {
        constants: fs.constants,
        realpathSync: (file: string) => file,
        lstatSync: (file: string) => file === path.dirname(route)
          ? { isDirectory: () => true }
          : [route, manifest].includes(file) ? { isFile: () => true, nlink: 1 } : undefined,
        readFileSync: () => "original code",
        writeFileSync: (file: string, text: string) => {
          assert.equal(file, route);
          assert.equal(text, "sorted code");
          applied = true;
        },
      };
      if (name === "node:path") return path;
      if (name === "node:module") return { createRequire: (path: string) => {
        assert.equal(path, manifest);
        return (name: string) => {
          assert.equal(name, "eslint");
          return { ESLint };
        };
      } };
      assert.fail(name);
    },
  });
  assert.deepEqual(linted, [route]);
  assert.equal(applied, true);
  assert.deepEqual(importSortOutcome(lines.join("\n")), { files: ["routes/index.tsx"] });
});

const requireTool = createRequire(import.meta.url);
const installed = (name: string) => path.dirname(requireTool.resolve(`${name}/package.json`));

test("only configured style fixes on literal generated paths, with runtime import order guarded", (t) => {
  const sandbox = fs.mkdtempSync(path.join(tmpdir(), "eslint-generated-"));
  t.after(() => fs.rmSync(sandbox, { force: true, recursive: true }));
  const workspace = path.join(sandbox, "workspace");
  const put = (name: string, contents: string) => {
    const file = path.join(workspace, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, contents);
  };
  const get = (name: string) => fs.readFileSync(path.join(workspace, name), "utf8");
  const support = (file: string) => "apps/site/src/start/" + file;
  const config = "eslint.config.cjs";
  put("package.json", "{}");
  put("apps/site/package.json", "{}");
  fs.mkdirSync(path.join(workspace, "node_modules"));
  for (const name of ["eslint", "typescript"])
    fs.symlinkSync(installed(name), path.join(workspace, "node_modules", name), "junction");
  // Use real ESLint fixes. The test ordering rule proposes moves deliberately
  // across barriers (unlike some plugin versions) so the guard must reject them.
  put(config, `
const parser = require(${JSON.stringify(requireTool.resolve("typescript-eslint"))}).parser;
module.exports = [
  { ignores: ["apps/site/src/start/ignored.ts"] },
  {
    files: ["**/*.ts", "**/*.mjs"],
    languageOptions: { parser },
    plugins: { import: { rules: { order: {
      meta: { fixable: "code" },
      create(context) {
        return { Program(node) {
          for (const [first, last] of [["./a", "./z"], ["./b", "./y"], ["./a.mjs", "./z.mjs"]]) {
            const a = node.body.find(entry => entry.source?.value === first);
            const z = node.body.find(entry => entry.source?.value === last);
            if (!a || !z || a.range[0] < z.range[0]) continue;
            const text = context.sourceCode.text;
            context.report({ node: a, message: first + " should be before " + last, fix(fixer) {
              return fixer.replaceTextRange([z.range[0], a.range[1]], text.slice(a.range[0], a.range[1]) +
                "\\n" + text.slice(z.range[0], a.range[0]).trimEnd());
            } });
          }
        } };
      },
    } } } },
    rules: { quotes: ["error", "single", { avoidEscape: true }], "import/order": "error", semi: ["error", "always"] },
  },
  { files: ["apps/site/src/start/off.ts"], rules: { quotes: "off", "import/order": "off" } },
];
`);
  const bound = `import z from "./z";\nimport a from "./a";\nconsole.log("it's fine", "useful", a, z)\n`;
  const withBarrier = (barrier: string) => bound.replace("import a", barrier + "\nimport a");
  const typed = bound.replace(`import a from "./a";`, `import type { A } from "./a";`);
  const files = {
    "literal[a].ts": bound,
    "literala.ts": bound,
    "typed.ts": typed,
    "bare.ts": withBarrier(`import "./init";`),
    "css.ts": withBarrier(`import style from "./app.css?inline";`),
    "comment.ts": withBarrier(`// Keep this comment with its import.`),
    "trailing.ts": bound.replace('import a from "./a";', 'import a from "./a"; // Keep attached to a.'),
    "mixed.ts": withBarrier(`import "./init";`).replace("console.log", `import y from "./y";\nimport type { B } from "./b";\nconsole.log`),
    "ignored.ts": bound,
    "off.ts": bound,
  };
  for (const [file, code] of Object.entries(files)) put(support(file), code);
  put("apps/site/authored.ts", bound);
  put("apps/sibling/src/start/other.ts", bound);
  put("../outside.ts", bound);
  fs.symlinkSync(path.join(sandbox, "outside.ts"), path.join(workspace, support("link.ts")));
  fs.symlinkSync(sandbox, path.join(workspace, support("linked")), "junction");
  put(support("record.mjs"), `import z from "./z.mjs";\nimport a from "./a.mjs";\nconsole.log(globalThis.order.join(""), a + z);\n`);
  for (const name of ["a", "z"])
    put(support(`${name}.mjs`), `export default (globalThis.order ??= []).push("${name}");\n`);
  const observed = () => execFileSync(process.execPath, [path.join(workspace, support("record.mjs"))], { encoding: "utf8" });
  assert.equal(observed(), "za 3\n");
  const requested = Object.keys(files).filter(file => file !== "literala.ts").map(support).concat(
    "apps/site/authored.ts", "apps/sibling/src/start/other.ts", support("link.ts"), support("linked/outside.ts"), "../outside.ts",
  );
  const apply = (order: string) => generatedStyleOutcome(execFileSync(
    process.execPath, ["-e", STYLE_NEW_STAND_INS, "--", ".", "apps/site", order, ...requested,
      ...(order === "safe" ? [support("record.mjs")] : [])], { cwd: workspace, encoding: "utf8" },
  ));
  const safe = apply("safe");
  assert.equal(safe.skipped, undefined);
  assert.equal(get(support("literal[a].ts")),
    `import z from './z';\nimport a from './a';\nconsole.log("it's fine", 'useful', a, z)\n`);
  assert.match(get(support("typed.ts")), /^import type \{ A \} from '\.\/a';\nimport z/);
  assert.match(get(support("mixed.ts")), /import type \{ B \} from '\.\/b';\nimport y/);
  assert.equal(observed(), "za 3\n");
  assert.ok(safe.remaining.some(({ file, rule }) => file === support("literal[a].ts") && rule === "import/order"));
  assert.ok(!safe.remaining.some(({ file }) => file === support("typed.ts")));
  const explicit = apply("explicit");
  assert.equal(explicit.skipped, undefined);
  assert.deepEqual(explicit.files, [support("literal[a].ts")]);
  assert.match(get(support("literal[a].ts")), /^import a from '\.\/a';\nimport z/);
  for (const file of ["bare.ts", "css.ts", "comment.ts", "trailing.ts", "mixed.ts"]) {
    assert.match(get(support(file)), /^import z\b/);
    assert.ok(explicit.remaining.some(({ file: actual }) => actual === support(file)));
  }
  for (const file of [
    support("literala.ts"), support("ignored.ts"), support("off.ts"), "apps/site/authored.ts",
    "apps/sibling/src/start/other.ts", "../outside.ts",
  ]) assert.equal(get(file), bound, file);
  assert.deepEqual(apply("off").remaining, []);
});
