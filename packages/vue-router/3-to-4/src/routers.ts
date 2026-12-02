// `new VueRouter({ mode, base, ... })` to `createRouter({ history, ... })`,
// `Vue.use(VueRouter)` removed, and the router options Vue Router 4 changed:
// `fallback`, `scrollBehavior`'s positions, `stringifyQuery`'s `?`.

import type { Edit, SgNode } from "codemod/ast-grep";
import { code, remove, replace } from "codemod/ast-edit";
import { lineAt } from "@codemod-models/vue-router-3";

import {
  emptyPlan,
  importApi,
  entriesOf,
  entryHolding,
  isFunction,
  keyName,
  manual,
  models,
  namedChildren,
  paramsOf,
  strip,
  type Plan,
} from "./shared.ts";

type HistoryKind = "web" | "hash" | "memory";
const HISTORIES: Record<HistoryKind, string> = { web: "createWebHistory", hash: "createWebHashHistory", memory: "createMemoryHistory" };
const MODES: Record<string, HistoryKind> = { history: "web", hash: "hash", abstract: "memory" };

/** Routers, plugin installs and router options. */
export function routersPlan(root: SgNode): Plan {
  const { v3, v4 } = models();
  const plan = emptyPlan();
  const add = (node: SgNode, edit: Edit | Edit[]) => {
    for (const e of Array.isArray(edit) ? edit : [edit]) plan.edits.push({ node, edit: e });
  };

  for (const router of v3.findRouters(root)) {
    const object = router.objectNode;
    if (!object) {
      if (router.optionsNode) {
        plan.manual.push(manual(router.node, router.file, router.line, "new VueRouter(options)", "the options aren't an object in this file; make it createRouter({ history, routes }) by hand (mode and base become history: createWebHistory(base))"));
        continue;
      }
      // createRouter's import first, so the import reads in order.
      const create = importApi(router.node, "createRouter");
      const history = importApi(router.node, HISTORIES.hash);
      add(router.node, [...create.edits, ...history.edits, replace(router.node, `${create.name}({ history: ${history.name}(), routes: [] })`)]);
      continue;
    }

    const modeNode = strip(router.modeNode);
    const dynamicMode = !!modeNode && (modeNode.is("identifier") || modeNode.is("member_expression"));
    if (router.modeNode && router.mode !== null && !MODES[router.mode]) {
      plan.manual.push(manual(router.modeNode, router.file, router.line, `mode: "${router.mode}"`, "not a Vue Router 3 mode; set history by hand"));
      continue;
    }
    if (router.modeNode && router.mode === null && !dynamicMode) {
      plan.manual.push(manual(router.modeNode, router.file, router.line, "mode", "a computed mode; set history to createWebHistory(base), createWebHashHistory() or createMemoryHistory(base) by hand"));
      continue;
    }

    // The options are copied into createRouter() when the edits are committed,
    // so the edits inside them can come after; making it first puts
    // createRouter first in the import.
    const create = importApi(router.node, "createRouter");
    add(router.node, [...create.edits, replace(router.node, code(`${create.name}($OPTIONS)`, { OPTIONS: router.optionsNode! }))]);
    // history: from mode and base
    let historyCode: string;
    const historyFor = (kind: HistoryKind) => {
      const history = importApi(router.node, HISTORIES[kind]);
      add(router.node, history.edits);
      return `${history.name}(${kind === "hash" ? "" : (router.baseNode?.text() ?? "")})`;
    };
    if (!router.modeNode) {
      historyCode = historyFor("hash");
      if (router.hasSpread) {
        plan.manual.push(manual(router.node, router.file, router.line, "new VueRouter({ ...options })", "the spread options may set mode or base, which Vue Router 4 ignores; the router now uses createWebHashHistory() (Vue Router 3's default mode); set history to match"));
      }
    } else if (router.mode !== null) {
      historyCode = historyFor(MODES[router.mode]);
    } else {
      const web = historyFor("web");
      const memory = historyFor("memory");
      const hash = historyFor("hash");
      const mode = modeNode!.text();
      historyCode = `${mode} === "history" ? ${web} : ${mode} === "abstract" ? ${memory} : ${hash}`;
    }

    const modeEntry = router.modeNode ? entryHolding(router.modeNode) : null;
    const needsRoutes = !router.routesNode && !router.hasSpread;
    if (modeEntry) {
      add(modeEntry, v4.replaceOption(modeEntry, "history", needsRoutes ? `${historyCode}, routes: []` : historyCode));
    } else {
      add(object, v4.addOption(object, "history", needsRoutes ? `${historyCode}, routes: []` : historyCode));
    }
    for (const node of [router.baseNode, router.fallbackNode]) {
      const entry = node ? entryHolding(node) : null;
      if (entry) add(entry, remove(entry));
    }
    if (router.stringifyQueryNode) stringifyQuery(router.stringifyQueryNode, router.file, plan);
    if (router.scrollBehaviorNode) scrollBehavior(router.scrollBehaviorNode, router.file, plan);
  }

  for (const install of v3.findInstalls(root)) {
    if (install.statementNode) plan.edits.push({ node: install.statementNode, edit: remove(install.statementNode) });
    else {
      plan.manual.push(manual(install.node, install.file, install.line, "Vue.use(VueRouter)", "Vue Router 4 installs with app.use(router); remove this install"));
    }
  }
  return plan;
}

/** The names `Vue.use(VueRouter)` was called on, whose imports may be unused once the installs go. */
export function installReceivers(root: SgNode): string[] {
  const { v3 } = models();
  return v3
    .findInstalls(root)
    .filter((i) => i.statementNode && i.receiverNode.is("identifier"))
    .map((i) => i.receiverNode.text());
}

/** Vue Router 4 adds the `?` itself: a custom `stringifyQuery` must not return it. */
function stringifyQuery(value: SgNode, file: string, plan: Plan): void {
  const entry = entryHolding(value);
  const line = lineAt(value);
  if (entry?.is("shorthand_property_identifier")) {
    plan.edits.push({ node: entry, edit: replace(entry, `stringifyQuery: (query) => ${entry.text()}(query).replace(/^\\?/, "")`) });
    return;
  }
  if (entry?.is("pair")) {
    plan.edits.push({ node: value, edit: replace(value, code('(query) => ($FN)(query).replace(/^\\?/, "")', { FN: value })) });
    return;
  }
  plan.manual.push(manual(value, file, line, "stringifyQuery", "Vue Router 4 adds the leading ? itself; return the query without it"));
}

const POSITION_KEYS = ["x", "y", "selector", "offset", "behavior"];
const RENAMED: Record<string, string> = { x: "left", y: "top", selector: "el" };

/** `{ x, y }` to `{ left, top }`, `selector` to `el`, `offset: { x, y }` to `left`/`top`, `savedPosition.x` to `.left`. */
function scrollBehavior(value: SgNode, file: string, plan: Plan): void {
  let fn: SgNode | null = strip(value);
  if (fn?.is("identifier")) fn = localFunction(fn);
  if (!fn || !isFunction(fn)) {
    plan.manual.push(manual(value, file, lineAt(value), "scrollBehavior", "returns { left, top } (not x, y) and { el } (not selector) in Vue Router 4; rename them in the function"));
    return;
  }
  const seen = new Set<number>();
  for (const object of [fn, ...fn.findAll({ rule: { kind: "object" } })].filter((o) => o.is("object"))) {
    if (seen.has(object.id())) continue;
    seen.add(object.id());
    // An offset's own { x, y } is flattened with its entry.
    const holder = object.parent();
    if (holder?.is("pair") && keyName(holder) === "offset") continue;
    const entries = entriesOf(object);
    const keys = entries.map((e) => keyName(e) ?? "");
    if (!keys.length || namedChildren(object).some((c) => c.is("spread_element"))) continue;
    if (!keys.every((k) => POSITION_KEYS.includes(k)) || !keys.some((k) => k !== "behavior")) continue;
    if (keys.includes("offset") && (keys.includes("x") || keys.includes("y"))) {
      plan.manual.push(manual(object, file, lineAt(object), "scrollBehavior offset", "both an offset and x/y; Vue Router 4 has only left/top"));
      continue;
    }
    for (const entry of entries) {
      const key = keyName(entry)!;
      if (RENAMED[key]) {
        if (entry.is("shorthand_property_identifier")) plan.edits.push({ node: entry, edit: replace(entry, `${RENAMED[key]}: ${key}`) });
        else plan.edits.push({ node: entry, edit: replace(entry.field("key")!, RENAMED[key]) });
      } else if (key === "offset") {
        const offset = strip(entry.is("pair") ? entry.field("value") : null);
        const inner = entriesOf(offset);
        if (!offset?.is("object") || inner.some((e) => !["x", "y"].includes(keyName(e) ?? "") || e.is("method_definition"))) {
          plan.manual.push(manual(entry, file, lineAt(entry), "scrollBehavior offset", "Vue Router 4 takes the offset as left/top beside el; move it there"));
          continue;
        }
        const text = inner
          .map((e) => (e.is("shorthand_property_identifier") ? `${RENAMED[e.text()]}: ${e.text()}` : `${RENAMED[keyName(e)!]}: ${e.field("value")!.text()}`))
          .join(", ");
        plan.edits.push({ node: entry, edit: inner.length ? replace(entry, text) : remove(entry) });
      }
    }
  }
  // savedPosition.x / .y
  const saved = paramsOf(fn)[2];
  const savedName = saved?.is("identifier") ? saved.text() : null;
  if (savedName) {
    for (const member of fn.findAll({ rule: { kind: "member_expression" } })) {
      const property = member.field("property");
      if (member.field("object")?.text() !== savedName || !property) continue;
      if (property.text() === "x" || property.text() === "y") plan.edits.push({ node: property, edit: replace(property, RENAMED[property.text()]) });
    }
  }
}

function localFunction(identifier: SgNode): SgNode | null {
  const name = identifier.text();
  const program = identifier.getRoot().root();
  const declaration = program.findAll({ rule: { kind: "function_declaration" } }).find((f) => f.field("name")?.text() === name);
  if (declaration) return declaration;
  const declarator = program.findAll({ rule: { kind: "variable_declarator" } }).find((d) => d.field("name")?.text() === name);
  const value = strip(declarator?.field("value"));
  return value && isFunction(value) ? value : null;
}
