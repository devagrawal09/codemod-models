// Adapter setup: `configure({ adapter: new Adapter() })` and the adapter
// imports it uses.

import type { SgNode } from "codemod/ast-grep";
import { callArgs, named, objectEntries, same, statementOf, unwrap } from "./ast.ts";
import { bindingsOf, exportOf, type Import } from "./bindings.ts";
import { definitionOf } from "./scope.ts";
import { ADAPTER_PACKAGE, rendererMajorOf } from "./version.ts";

/** An import or require of an adapter package. */
export interface AdapterImport extends Import {
  /** The adapter package: `enzyme-adapter-react-16`. */
  module: string;
  /** The renderer major in its name, or null. */
  rendererMajor: number | null;
}

/** `configure({ adapter: new Adapter(), disableLifecycleMethods: true })`, through any Enzyme binding. */
export interface ConfigureCall {
  node: SgNode;
  /** The top-level statement it is in. */
  statementNode: SgNode;
  optionsNode: SgNode | null;
  /** The option keys when the options are an object literal; null otherwise. */
  options: string[] | null;
  /** The `adapter` option's value. */
  adapterNode: SgNode | null;
  /** The adapter import `new X()` constructs, when it is one. */
  adapter: AdapterImport | null;
}

/** The adapter imports and requires of `node`'s file. */
export function findAdapterImportsIn(node: SgNode): AdapterImport[] {
  const out: AdapterImport[] = [];
  for (const statement of named(node.getRoot().root()))
    for (const binding of bindingsOf(statement, (m) => ADAPTER_PACKAGE.test(m))) {
      const source = statement.kind() === "import_statement" ? statement.field("source") : statement.find({ rule: { kind: "string", inside: { kind: "arguments" } } });
      const module = source?.text().slice(1, -1) ?? "";
      out.push({ ...binding, module, rendererMajor: rendererMajorOf(module) });
    }
  return out;
}

/** The `configure` calls of `root`'s subtree. */
export function findConfigureCallsIn(root: SgNode, imports: Import[], adapters: AdapterImport[]): ConfigureCall[] {
  const out: ConfigureCall[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    if (exportOf(call.field("function"), imports) !== "configure") continue;
    const optionsNode = callArgs(call)[0] ?? null;
    const entries = objectEntries(optionsNode);
    const adapterNode = entries?.find((e) => e.key === "adapter")?.value ?? null;
    let adapter: AdapterImport | null = null;
    const created = unwrap(adapterNode);
    if (created?.kind() === "new_expression") {
      let ctor = unwrap(created.field("constructor"));
      // `new Adapter.default()` style: read the base binding.
      while (ctor?.kind() === "member_expression") ctor = unwrap(ctor.field("object"));
      if (ctor?.kind() === "identifier") {
        const declaration = definitionOf(ctor);
        adapter = adapters.find((a) => same(a.localNode, declaration)) ?? null;
      }
    }
    out.push({ node: call, statementNode: statementOf(call), optionsNode, options: entries ? entries.map((e) => e.key) : null, adapterNode, adapter });
  }
  return out;
}
