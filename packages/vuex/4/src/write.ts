// Edit helpers: they return changes for commitChanges() and never commit.
// Edits on a .vue file's script come back lifted to the .vue file.

import type { Edit, SgNode } from "codemod/ast-grep";
import { code, ensureImport, replace } from "codemod/ast-edit";
import { type FileChange } from "codemod/files";
import type { CommitChange } from "codemod/workflow";

import { apiOf } from "./bindings.ts";
import { blockOf, liftEdits } from "./sfc.ts";
import { argsOf, declarationOf, named, unwrap, where } from "./syntax.ts";

/** Edits made on `pairs`' nodes, lifted to the .vue file when they are in one of its blocks. */
export function lift(pairs: { node: SgNode; edit: Edit | null }[]): CommitChange[] {
  const real = pairs.filter((p): p is { node: SgNode; edit: Edit } => !!p.edit);
  if (!real.length) return [];
  return blockOf(real[0].node) ? liftEdits(real) : real.map((p) => p.edit);
}

/**
 * Replaces `new Store(options)` (or `new Vuex.Store<State>(options)`) with
 * `createStore(options)`, keeping its type arguments, and imports
 * `createStore` from vuex. With Vuex bound by `require()`, it calls
 * `Vuex.createStore(options)` on that binding instead of adding an import.
 * Throws when `node` is not a `new Store(...)`.
 */
export function replaceStoreConstructor(node: SgNode): CommitChange[] {
  const expr = unwrap(node);
  if (!expr?.is("new_expression") || apiOf(expr.field("constructor"))?.name !== "Store") {
    throw new Error(`${where(node)}: replaceStoreConstructor() takes a \`new Store(...)\` of vuex, got \`${node.text().slice(0, 40)}\``);
  }
  const args = argsOf(expr);
  if (args.length > 1) throw new Error(`${where(node)}: new Store() takes one options argument, this one has ${args.length}`);
  const typeArgs = expr.field("type_arguments") ?? named(expr).find((c) => c.is("type_arguments")) ?? null;
  const callee = unwrap(expr.field("constructor"))!;
  const base = callee.is("member_expression") ? unwrap(callee.field("object")) : null;
  const required = base?.is("identifier") && declarationOf(base)?.node.is("variable_declarator");
  const imported = required ? { name: `${base!.text()}.createStore`, edit: null } : ensureImport(expr, { from: "vuex", name: "createStore" });
  const call = args[0]
    ? code(`${imported.name}${typeArgs?.text() ?? ""}($OPTIONS)`, { OPTIONS: args[0] })
    : code(`${imported.name}${typeArgs?.text() ?? ""}({})`);
  return lift([
    { node: expr, edit: replace(expr, call) },
    { node: expr, edit: imported.edit },
  ]);
}

/** Makes a Vuex export available in `node`'s file: its local name, and the import to add (if any). */
export function importFromVuex(node: SgNode, name: string): { name: string; changes: CommitChange[] } {
  const imported = ensureImport(node, { from: "vuex", name });
  return { name: imported.name, changes: lift([{ node, edit: imported.edit }]) };
}

export interface ComponentStoreTypeOptions {
  /** The state type's text (`RootState`); `any` when not given. */
  stateType?: string;
  /** Where the state type is imported from, relative to the new file (`./store`). */
  stateFrom?: string;
  /** Whether the state type is the module's default export. */
  stateDefault?: boolean;
}

/**
 * A new declaration file at `path` that types `this.$store` (and `$store`
 * in templates) for every component, as Vuex 4 asks projects to declare:
 * a `$store: Store<State>` in Vue's ComponentCustomProperties.
 */
export function addComponentStoreType(path: string, options: ComponentStoreTypeOptions = {}): CommitChange[] {
  const state = options.stateType ?? "any";
  const lines = [`import type { Store } from "vuex";`];
  if (options.stateFrom && options.stateType) {
    lines.push(options.stateDefault ? `import type ${state} from "${options.stateFrom}";` : `import type { ${state} } from "${options.stateFrom}";`);
  }
  lines.push("", `declare module "vue" {`, `  interface ComponentCustomProperties {`, `    $store: Store<${state}>;`, `  }`, `}`, "");
  // A FileChange literal: Node's stub of codemod/ast-edit has no createFile export.
  const change: FileChange = { op: "create", path, text: lines.join("\n") };
  return [change];
}
