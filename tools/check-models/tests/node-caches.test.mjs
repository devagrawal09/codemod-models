import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { nodeCaches } from "../node-caches.mjs";

test("finds typed and inferred module caches without flagging stable data or local caches", () => {
  const types = fileURLToPath(new URL("../../../node_modules/codemod/types/index.d.ts", import.meta.url));
  const name = fileURLToPath(new URL("./example.ts", import.meta.url));
  const source = ts.createSourceFile(name, `
    import { parse, type SgNode as Node, type SgRoot } from "codemod/ast-grep";
    import { symbols } from "codemod/semantic";
    interface Entry { matches: Node[] }
    const typed = new Map<string, Entry>();
    const roots = new WeakSet<SgRoot>();
    const hidden = (() => {
      const closedOver = new Map<string, SgRoot>();
      const unretained = new Set<SgRoot>();
      unretained.add(parse("typescript", "x()"));
      return (node: Node) => {
        const local = new Set([node]);
        closedOver.set(node.getRoot().filename(), local.values().next().value!.getRoot());
        return closedOver.get(node.getRoot().filename());
      };
    })();
    class Tables {
      static byFile = new Map<string, Node[]>();
      static looseByFile = new Map();
      static add(node: Node) { Tables.looseByFile.set("x", node); }
      instanceOnly = new Set<SgRoot>();
    }
    const inferred = { matches: parse("typescript", "x()").root().findAll("x()") };
    const loose = new Map();
    const assignments: Record<string, unknown> = {};
    const stable = new Map<string, { file: string; start: number; end: number }>();
    const texts = inferred.matches.map((node) => node.text());
    function read(node: Node) {
      const local = new Set([node]);
      const [ref] = symbols("typescript").references.get(node) ?? [];
      if (ref) loose.set("x", ref.node);
      assignments.x = node.find("x()");
      stable.set("x", { file: node.getRoot().filename(), start: 0, end: 1 });
      return local;
    }
  `, ts.ScriptTarget.ESNext, true);
  const options = { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.NodeNext, strict: true, skipLibCheck: true, types: [] };
  const host = ts.createCompilerHost(options);
  const getSourceFile = host.getSourceFile;
  host.getSourceFile = (file, ...args) => file === source.fileName ? source : getSourceFile(file, ...args);
  const program = ts.createProgram([source.fileName, types], options, host);
  assert.deepEqual(nodeCaches(program, [program.getSourceFile(name)]).map(({ name }) => name), [
    "typed", "roots", "closedOver", "byFile", "looseByFile", "inferred", "loose", "assignments",
  ]);
});
