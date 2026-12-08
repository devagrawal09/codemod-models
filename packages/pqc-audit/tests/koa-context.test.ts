import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("the JS audit follows Koa context stores only along proven registration chains", { skip: !CLI }, () => {
  const output = run("../workflow.ts", "fixtures/koa-context", { output: "full" });
  type Site = { file: string; line: number; operation: string; api: string };
  const sites = (rows: Site[]) => rows.filter(({ operation, api }) => operation === "sign" && api !== "node:crypto.createSign")
    .map(({ file, line, api }) => [file, line, api]);
  const expected = [["handlers.js", 1, "node:crypto.createSign().sign"], ["handlers.js", 2, "node:crypto.createSign().sign"]];
  assert.deepEqual(sites(output.observations.uses), expected);
  assert.deepEqual(sites(output.report.findings), expected);
  const lookalikes = output.observations.lookalikes.map(({ file, line, name }: { file: string; line: number; name: string }) => [file, line, name]);
  assert.deepEqual(lookalikes, [["handlers.js", 3, "sign"], ["handlers.js", 4, "sign"], ["routes.js", 17, "sign"], ["routes.js", 24, "sign"]]);
});
