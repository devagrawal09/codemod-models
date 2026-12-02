// The Composition API side of Vuex 4: useStore(), injection keys, and the
// `$store` type components get from a ComponentCustomProperties declaration.

import type { SgNode } from "codemod/ast-grep";

import { apiOf } from "./bindings.ts";
import { findInstalls } from "./stores.ts";
import { argsOf, declarationOf, fileOf, importOf, lineOf, literalString, named, programOf, programsOf, resolveValue, unwrap } from "./syntax.ts";

export interface UseStore {
  /** The `useStore()` call. */
  node: SgNode;
  /** The injection key passed, or null for the default key. */
  keyNode: SgNode | null;
  /** The variable the store is assigned to, or null. */
  name: string | null;
  file: string;
  line: number;
}

export interface InjectionKey {
  /** The key's declaration (`const key: InjectionKey<Store<State>> = Symbol()`), or the expression when it can't be followed. */
  node: SgNode;
  /** The variable name, `storeKey` for Vuex's default key, or null. */
  name: string | null;
  /** `State` in `InjectionKey<Store<State>>`, or null. */
  stateTypeNode: SgNode | null;
  /** Where the key is used in the file read: `useStore`, `install`, or `declaration` for a key only declared there. */
  usedBy: ("useStore" | "install" | "declaration")[];
  file: string;
  line: number;
}

export interface ComponentStoreType {
  /** The `$store: Store<State>` property signature. */
  node: SgNode;
  /** The module augmented: `vue` or `@vue/runtime-core`. */
  module: string;
  /** `Store<State>`. */
  typeNode: SgNode | null;
  file: string;
  line: number;
}

/** Every `useStore()` call under `node`. */
export function findUseStores(node: SgNode): UseStore[] {
  const out: UseStore[] = [];
  for (const program of programsOf(node)) {
    for (const call of program.findAll({ rule: { kind: "call_expression" } })) {
      if (apiOf(call.field("function"))?.name !== "useStore") continue;
      const parent = call.parent();
      const name = parent?.is("variable_declarator") && parent.field("name")?.is("identifier") ? parent.field("name")!.text() : null;
      out.push({ node: call, keyNode: argsOf(call)[0] ?? null, name, file: fileOf(call), line: lineOf(call) });
    }
  }
  return out;
}

/**
 * The injection keys under `node`: keys given to `useStore(key)` or to an
 * install (`app.use(store, key)`), followed to their declarations (in other
 * files too), and keys declared as `InjectionKey<Store<...>>`.
 */
export function findInjectionKeys(node: SgNode): InjectionKey[] {
  const byKey = new Map<string, InjectionKey>();
  const add = (expr: SgNode, use: InjectionKey["usedBy"][number]) => {
    const record = keyRecord(expr);
    const k = `${record.file}:${record.node.range().start.index}`;
    const found = byKey.get(k);
    if (found) {
      if (!found.usedBy.includes(use)) found.usedBy.push(use);
    } else byKey.set(k, { ...record, usedBy: [use] });
  };
  for (const use of findUseStores(node)) if (use.keyNode) add(use.keyNode, "useStore");
  for (const install of findInstalls(node)) if (install.keyNode) add(install.keyNode, "install");
  for (const program of programsOf(node)) {
    for (const decl of program.findAll({ rule: { kind: "variable_declarator" } })) {
      if (storeTypeOf(decl)) add(decl.field("name")!, "declaration");
    }
  }
  return [...byKey.values()];
}

function keyRecord(expr: SgNode): Omit<InjectionKey, "usedBy"> {
  const n = unwrap(expr)!;
  if (apiOf(n)?.name === "storeKey") return { node: n, name: "storeKey", stateTypeNode: null, file: fileOf(n), line: lineOf(n) };
  let decl: SgNode | null = null;
  if (n.is("identifier")) {
    const local = declarationOf(n);
    if (local?.kind === "variable") decl = local.node;
    else decl = resolveValue(n)?.parent() ?? null;
  } else if (n.is("member_expression")) decl = resolveValue(n)?.parent() ?? null;
  if (decl?.is("variable_declarator")) {
    return { node: decl, name: decl.field("name")?.text() ?? null, stateTypeNode: storeTypeOf(decl), file: fileOf(decl), line: lineOf(decl) };
  }
  return { node: n, name: n.is("identifier") ? n.text() : null, stateTypeNode: null, file: fileOf(n), line: lineOf(n) };
}

/** `State` in a declarator typed `InjectionKey<Store<State>>` (Store imported from Vuex), else null. */
function storeTypeOf(decl: SgNode): SgNode | null {
  const annotation = decl.field("type");
  if (!annotation || !/InjectionKey\s*</.test(annotation.text())) return null;
  for (const generic of annotation.findAll({ rule: { kind: "generic_type" } })) {
    const name = named(generic)[0];
    if (!name || name.text().split(".").pop() !== "Store") continue;
    const source = importOf(programOf(decl), name.text().split(".")[0])?.source;
    if (source !== "vuex") continue;
    return named(generic.field("type_arguments") ?? named(generic).find((c) => c.is("type_arguments")))[0] ?? null;
  }
  return null;
}

/** Every `$store` property declared in a ComponentCustomProperties augmentation of Vue under `node`. */
export function findComponentStoreTypes(node: SgNode): ComponentStoreType[] {
  const out: ComponentStoreType[] = [];
  for (const program of programsOf(node)) {
    let modules: SgNode[] = [];
    try {
      modules = program.findAll({ rule: { kind: "module" } });
    } catch {
      continue; // JavaScript has no module declarations.
    }
    for (const module of modules) {
      const name = literalString(module.field("name"));
      if (name !== "vue" && name !== "@vue/runtime-core") continue;
      for (const iface of module.findAll({ rule: { kind: "interface_declaration" } })) {
        if (iface.field("name")?.text() !== "ComponentCustomProperties") continue;
        for (const prop of iface.findAll({ rule: { kind: "property_signature" } })) {
          if (prop.field("name")?.text() !== "$store") continue;
          out.push({ node: prop, module: name, typeNode: named(prop.field("type"))[0] ?? null, file: fileOf(prop), line: lineOf(prop) });
        }
      }
    }
  }
  return out;
}
