// A finding's workflow option reads `EXTENDING.md → <step> → <file> (<extension point>)`. Each hop
// has to exist where the registry package puts it: the step is a step title in workflow.ts and a
// heading in EXTENDING.md, the file is a module of the package, and an EXTENDING.md#anchor in the
// report text is a heading of the file.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

const at = (path: string) => new URL(`../${path}`, import.meta.url);
const report = readFileSync(at("migration/report.ts"), "utf8");
const workflow = readFileSync(at("workflow.ts"), "utf8");
const extending = readFileSync(at("EXTENDING.md"), "utf8");
const headings = [...extending.matchAll(/^#{2,3} (.+)$/gm)].map((m) => m[1]!);
const anchor = (heading: string) => heading.toLowerCase().replace(/[^\w\s-]/g, "").trim().replace(/\s/g, "-");

test("every workflow option's step is a workflow step and an EXTENDING.md heading, and its file exists", () => {
  const steps = [...report.matchAll(/^\s*step: "([^"]+)",\n\s*file: "([^"]+)",/gm)];
  assert.ok(steps.length >= 9, `${steps.length} workflow options found`);
  for (const [, step, file] of steps) {
    assert.ok(workflow.includes(JSON.stringify(step)), `not a step in workflow.ts: ${step}`);
    assert.ok(headings.includes(step!), `no EXTENDING.md heading: ${step}`);
    assert.ok(existsSync(at(file!)), `no such module: ${file}`);
  }
});

test("EXTENDING.md anchors in the report text are headings of the file", () => {
  const anchors = [...report.matchAll(/EXTENDING\.md#([\w-]+)/g)].map((m) => m[1]!);
  assert.ok(anchors.length > 0);
  for (const name of anchors) assert.ok(headings.map(anchor).includes(name), `no heading for #${name}`);
});
