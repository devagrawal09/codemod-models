import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { runWorkflow } from "codemod/testing";

const pkg = fileURLToPath(new URL("..", import.meta.url));
async function classify(source: string) {
  const dir = mkdtempSync(join(pkg, ".data-expression-"));
  try {
    const workflow = join(dir, "workflow.ts");
    writeFileSync(workflow, `import { step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { dataExpression } from "../src/data-expression.ts";
export default async function main() { return step("classify", () => {
  const root = parse({path: "input.ts", text: ${JSON.stringify(source)}, language: "typescript"}).root();
  // The fixture supplies the ambient object; the language model has no Node global.
  const key = node => {
    if (node?.kind() !== "member_expression" || node.field("object")?.text() !== "process.env") return null;
    const name = node.field("property")?.text();
    return name && !(name in Object.prototype) ? name : null;
  };
  const bindings = new Map(); const out = {};
  for (const decl of root.findAll({rule:{kind:"variable_declarator"}})) {
    const name = decl.field("name").text(); const kind = dataExpression(decl.field("value"), bindings, key, true);
    out[name] = kind; if (kind) bindings.set(name, kind);
  }
  return out;
}); }`);
    writeFileSync(join(dir, "codemod.yaml"), 'schema_version: "1.0"\nname: data-expression-test\nversion: 0.0.0\nengine: "2.2"\nworkflow: workflow.ts\n');
    const run = await runWorkflow(workflow, { target: { "input.ts": source }, host: "quickjs" });
    if (run.status !== "succeeded") throw new Error(run.steps.at(-1)?.error ?? run.error ?? run.status);
    return run.steps.at(-1)!.result;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("independent string and array data expressions have bounded kinds", async () => {
  const source = "const parts = ['red', 'blue']; const extended = [...parts, 'green']; const title = extended.join(':'); const found = parts.includes(process.env.COLOR ?? 'red'); const tone = found ? 'yes' : 'no'; const text = `answer=${tone}`;";
  assert.deepEqual(await classify(source), { parts: "strings", extended: "strings", title: "string", found: "boolean", tone: "string", text: "string" });
  const result = Function("process", `${source}; return [title, text]`)({ env: {} });
  assert.deepEqual(result, ["red:blue:green", "answer=yes"]);
});

test("unknown calls, computed properties and non-string arrays have no kind", async () => {
  const source = "const values = ['a']; const a = values.map(x => x); const b = values['join']('-'); const c = values.join(...values); const d = [{x: 1}].join(); const e = `${unknown()}`; const f = process.env[lookup()];";
  assert.deepEqual(await classify(source), { values: "strings", a: null, b: null, c: null, d: null, e: null, f: null });
});

test("list, optional interpolation, and object-array data are classified without evaluation", async () => {
  const source = "const input = process.env.ITEMS; const chosen = input ? input : 'none'; const label = `entry:${chosen}`; const words = (process.env.ITEMS ?? '').split('|').map(x => x.trim()).filter(Boolean); const all = ['root', ...(input ? words : [])]; const output = all.join('/'); const notes = [{name: 'leaf'}] as const; const copied = [...notes];";
  assert.deepEqual(await classify(source), {
    input: "optional-string", chosen: "optional-string", label: "string", words: "strings",
    all: "strings", output: "string", notes: "data-array", copied: "data-array",
  });
  const actual = Function("process", `${source.replace(" as const", "")}; return [label, output, copied]`)({ env: { ITEMS: " early | | late " } });
  assert.deepEqual(actual, ["entry: early | | late ", "root/early/late", [{ name: "leaf" }]]);
});

test("list operations do not admit arbitrary callbacks, spreads or object coercion", async () => {
  const source = "const xs = ['a']; const a = xs.map(x => transform(x)); const b = xs.filter(custom); const c = xs.map(async x => x.trim()); const d = xs.map(x => x.trim('x')); const e = xs.map(x => other.trim()); const f = ({x: get()}); const g = [f]; const h = xs.join(...xs); const i = [{name:'leaf'}].join('/');";
  assert.deepEqual(await classify(source), { xs: "strings", a: null, b: null, c: null, d: null, e: null, f: null, g: null, h: null, i: null });
});

test("a truthy environment check refines only the same field in its true branch", async () => {
  const source = `const same = process.env.ITEMS
    ? process.env.ITEMS.split("|").map(x => x.trim()).filter(Boolean) : [];
const other = process.env.ITEMS ? process.env.OTHER.split("|") : [];
const opposite = process.env.ITEMS ? [] : process.env.ITEMS.split("|");
const composed = ["root", ...(process.env.ITEMS
  ? process.env.ITEMS.split("|").map((x) => x.trim()).filter(Boolean) : [])];`;
  assert.deepEqual(await classify(source), { same: "strings", other: null, opposite: null, composed: "strings" });
  const observe = Function("process", source.split("const other")[0] + "return same;");
  assert.deepEqual(observe({ env: {} }), []);
  assert.deepEqual(observe({ env: { ITEMS: " first | | second " } }), ["first", "second"]);
  const observeComposition = Function("process", source.slice(source.indexOf("const composed")) + "return composed;");
  assert.deepEqual(observeComposition({ env: { ITEMS: " first | | second " } }), ["root", "first", "second"]);
});

test("inherited environment members are not ordinary string fields", async () => {
  const source = `const inherited = process.env.constructor ? process.env.constructor.split("|") : [];
const method = process.env.toString;
const prototype = process.env.__proto__;`;
  assert.deepEqual(await classify(source), { inherited: null, method: null, prototype: null });
  assert.throws(() => Function("process", source)({ env: {} }), TypeError);
});
