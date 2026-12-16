import assert from "node:assert/strict";
import { resolve } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { SORT_WRITTEN_IMPORTS } from "../sort-imports.ts";

test("uses the existing ESLint fix for imports only, on the existing write set", async () => {
  const workspace = resolve("fixture");
  const route = resolve(workspace, "routes/index.tsx");
  const linted: string[] = [];
  let applied = false;
  class ESLint {
    constructor(options: { cwd: string; fix: (diagnostic: { ruleId: string }) => boolean }) {
      assert.equal(options.cwd, workspace);
      assert.equal(options.fix({ ruleId: "simple-import-sort/imports" }), true);
      assert.equal(options.fix({ ruleId: "simple-import-sort/exports" }), false);
      assert.equal(options.fix({ ruleId: "react-hooks/set-state-in-effect" }), false);
    }
    lintFiles(paths: string[]) {
      linted.push(...paths);
      return [{ output: "sorted code" }];
    }
    static outputFixes(results: { output: string }[]) {
      applied = results[0]?.output === "sorted code";
    }
  }
  await runInNewContext(SORT_WRITTEN_IMPORTS, {
    process: { argv: ["node", workspace, route, route, resolve(workspace, "deleted.ts")] },
    console: { log: () => {}, warn: (message: string) => assert.fail(message) },
    require(name: string) {
      if (name === "node:fs") return { existsSync: (path: string) => path === route };
      if (name === "node:path") return { resolve };
      if (name === "node:module") return { createRequire: (path: string) => {
        assert.equal(path, resolve(workspace, "package.json"));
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
});
