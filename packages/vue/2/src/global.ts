// Vue 2's global API: `Vue.use`, `Vue.component`, `Vue.config.*`,
// `Vue.prototype.*`, and root instances (`new Vue({...})`).

import type { SgNode } from "codemod/ast-grep";

import { apiOf, entriesOf, keyName, namedChildren, strip, unquote, valueOf } from "./bindings.ts";
import { findComponents, type Component } from "./components.ts";
import { scriptRoots } from "./sfc.ts";

/** The constructor's static members Vue 2 documents. */
export const GLOBAL_API = [
  "extend",
  "nextTick",
  "set",
  "delete",
  "directive",
  "filter",
  "component",
  "use",
  "mixin",
  "compile",
  "observable",
  "version",
  "config",
  "prototype",
  "util",
] as const;

export interface GlobalApiUse {
  /** The outermost member expression (`Vue.config.productionTip`), or the call when it is called. */
  node: SgNode;
  /** The path without `Vue.`: `use`, `config.productionTip`, `prototype.$http`. */
  path: string;
  /** For a call: its arguments. */
  argNodes: SgNode[];
  /** For an assignment (`Vue.config.x = 1`, `Vue.prototype.$y = z`): the assignment and its value. */
  assignmentNode: SgNode | null;
  valueNode: SgNode | null;
  /** The statement it is in, when it is a whole statement. */
  statementNode: SgNode | null;
}

/** Uses of the `Vue` constructor's static API in `root`'s scripts. `name` narrows by first segment (`"use"`, `"config"`). */
export function findGlobalApiUses(root: SgNode, name?: string): GlobalApiUse[] {
  const uses: GlobalApiUse[] = [];
  for (const program of scriptRoots(root)) {
    for (const member of program.findAll({ rule: { any: [{ kind: "member_expression" }, { kind: "subscript_expression" }] } })) {
      const api = apiOf(member);
      if (!api?.startsWith("Vue.")) continue;
      // Only the outermost path: skip `Vue.config` inside `Vue.config.x`.
      const parent = member.parent();
      if (parent && (parent.is("member_expression") || parent.is("subscript_expression")) && parent.field("object")?.id() === member.id() && apiOf(parent)) continue;
      const path = api.slice(4);
      if (name && path.split(".")[0] !== name) continue;
      const call = parent?.is("call_expression") && parent.field("function")?.id() === member.id() ? parent : null;
      const assignment = parent?.is("assignment_expression") && parent.field("left")?.id() === member.id() ? parent : null;
      const node = call ?? member;
      const holder = (call ?? assignment ?? member).parent();
      uses.push({
        node,
        path,
        argNodes: call ? namedChildren(call.field("arguments")) : [],
        assignmentNode: assignment,
        valueNode: assignment?.field("right") ?? null,
        statementNode: holder?.is("expression_statement") ? holder : null,
      });
    }
  }
  return uses.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** Options a root instance passes that aren't component options: `router`, `store`, `i18n`, `vuetify`... */
const COMPONENT_OPTIONS = new Set([
  "el", "template", "render", "renderError", "data", "props", "propsData", "computed", "methods", "watch",
  "beforeCreate", "created", "beforeMount", "mounted", "beforeUpdate", "updated", "activated", "deactivated",
  "beforeDestroy", "destroyed", "errorCaptured", "serverPrefetch", "directives", "filters", "components",
  "parent", "mixins", "extends", "provide", "inject", "name", "delimiters", "functional", "model",
  "inheritAttrs", "comments",
]);

export interface RootInstance {
  /** The `new Vue(...)` expression. */
  node: SgNode;
  component: Component;
  /** The element it mounts on: `el`, or `.$mount(x)`'s argument. */
  mountNode: SgNode | null;
  /** The `.$mount(...)` call chained on it, or null. */
  mountCall: SgNode | null;
  /** `render: h => h(App)`: the root component's expression, or null. */
  appNode: SgNode | null;
  /** Options that aren't component options (installed plugins' instances: `router`, `store`, `i18n`). */
  pluginOptions: { name: string; node: SgNode; valueNode: SgNode | null }[];
  /** Whether nothing is mounted and there is no render or template: an event bus. */
  isEventBus: boolean;
}

/** `new Vue({...})` instances, with what they mount and render and which plugin options they pass. */
export function findRootInstances(root: SgNode): RootInstance[] {
  return findComponents(root)
    .filter((c) => c.kind === "root")
    .map((component) => {
      const created = component.wrapperNode!;
      const entries = component.node.is("object") ? entriesOf(component.node) : [];
      const option = (n: string) => entries.find((e) => keyName(e) === n) ?? null;
      const member = created.parent()?.is("member_expression") || created.parent()?.is("parenthesized_expression") ? created.parent() : null;
      const outer = member?.is("parenthesized_expression") ? member.parent() : member;
      const mountCall =
        outer?.is("member_expression") && outer.field("property")?.text() === "$mount" && outer.parent()?.is("call_expression") ? outer.parent() : null;
      const el = option("el");
      const mountNode = (mountCall ? namedChildren(mountCall.field("arguments"))[0] : null) ?? (el ? valueOf(el) : null);
      const render = option("render");
      let appNode: SgNode | null = null;
      const fn = render ? strip(valueOf(render)) : null;
      if (fn) {
        const call = fn.find({ rule: { kind: "call_expression" } });
        const first = call ? namedChildren(call.field("arguments"))[0] : null;
        if (first && call?.field("function")?.text() === (fn.field("parameter") ?? namedChildren(fn.field("parameters"))[0])?.text()) appNode = first;
      }
      const pluginOptions = entries
        .map((e) => ({ name: keyName(e) ?? "", node: e, valueNode: valueOf(e) }))
        .filter((o) => !COMPONENT_OPTIONS.has(o.name));
      return {
        node: created,
        component,
        mountNode,
        mountCall,
        appNode,
        pluginOptions,
        isEventBus: !mountNode && !render && !option("template") && !option("el"),
      };
    });
}

export interface GlobalRegistration {
  /** The `Vue.component(...)`/`Vue.directive(...)`/`Vue.filter(...)`/`Vue.mixin(...)`/`Vue.use(...)` call. */
  node: SgNode;
  kind: "component" | "directive" | "filter" | "mixin" | "use";
  /** The registered name (`component`, `directive`, `filter`), or null. */
  name: string | null;
  /** What is registered or installed. */
  valueNode: SgNode | null;
  /** `Vue.use(plugin, options)`'s options. */
  optionsNode: SgNode | null;
}

/** Global registrations through the constructor, in source order. */
export function findGlobalRegistrations(root: SgNode): GlobalRegistration[] {
  return findGlobalApiUses(root)
    .filter((u) => ["component", "directive", "filter", "mixin", "use"].includes(u.path) && u.node.is("call_expression"))
    .map((u) => {
      const kind = u.path as GlobalRegistration["kind"];
      const [a, b] = u.argNodes;
      if (kind === "mixin") return { node: u.node, kind, name: null, valueNode: a ?? null, optionsNode: null };
      if (kind === "use") return { node: u.node, kind, name: null, valueNode: a ?? null, optionsNode: b ?? null };
      return { node: u.node, kind, name: a?.is("string") ? unquote(a.text()) : null, valueNode: b ?? null, optionsNode: null };
    });
}
