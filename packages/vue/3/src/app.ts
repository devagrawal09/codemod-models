// Apps: `createApp(Root, props)`, what is installed and registered on them,
// their config and where they mount.

import type { SgNode } from "codemod/ast-grep";

import { apiOf, isAppExpression, namedChildren, strip, unquote } from "./bindings.ts";
import { scriptRoots } from "./sfc.ts";

/** App methods that return the app, so calls chain. */
export const CHAINABLE = ["use", "component", "directive", "mixin", "provide"] as const;

export interface AppCall {
  /** The call: `app.use(router)`, or a member of a chain. */
  node: SgNode;
  /** `use`, `component`, `directive`, `mixin`, `provide`, `mount`, `unmount`, `runWithContext`. */
  method: string;
  argNodes: SgNode[];
  /** `component`, `directive`, `provide`: the name or key, when it is a string. */
  name: string | null;
}

export interface AppConfigUse {
  /** The assignment: `app.config.errorHandler = ...`. */
  node: SgNode;
  /** The path under config: `errorHandler`, `globalProperties.$http`, `compilerOptions.isCustomElement`. */
  path: string;
  valueNode: SgNode | null;
}

export interface App {
  /** The `createApp(...)` call. */
  node: SgNode;
  /** `createApp` or `createSSRApp`. */
  factory: string;
  /** The root component, as passed. */
  rootNode: SgNode | null;
  /** Root props, as passed. */
  propsNode: SgNode | null;
  /** The const the app is held in, or null when it is only chained on. */
  nameNode: SgNode | null;
  /** Calls on the app, chained or through its name, in source order. */
  calls: AppCall[];
  /** `app.config.x = ...` assignments. */
  config: AppConfigUse[];
  /** The `mount(...)` call's target, or null. */
  mountNode: SgNode | null;
}

/** Apps created in `root`'s scripts. */
export function findApps(root: SgNode): App[] {
  const apps: App[] = [];
  for (const program of scriptRoots(root)) {
    for (const call of program.findAll({ rule: { kind: "call_expression" } })) {
      const factory = apiOf(call.field("function"));
      if (factory !== "createApp" && factory !== "createSSRApp") continue;
      const [rootNode, propsNode] = namedChildren(call.field("arguments"));
      // Climb the chain built on the call; the const that holds its end names the app.
      let end = call;
      const calls: AppCall[] = [];
      for (;;) {
        const member = end.parent();
        const next = member?.is("member_expression") && member.field("object")?.id() === end.id() ? member.parent() : null;
        if (!next?.is("call_expression")) break;
        calls.push(appCall(next, member!.field("property")!.text()));
        end = next;
        if (!(CHAINABLE as readonly string[]).includes(member!.field("property")!.text())) break;
      }
      const declarator = end.parent()?.is("variable_declarator") ? end.parent() : null;
      const nameNode = declarator?.field("name")?.is("identifier") ? declarator.field("name") : null;
      const config: AppConfigUse[] = [];
      let mountNode: SgNode | null = calls.find((c) => c.method === "mount")?.argNodes[0] ?? null;
      if (nameNode) {
        const name = nameNode.text();
        for (const member of program.findAll({ rule: { kind: "member_expression" } })) {
          const object = strip(member.field("object"));
          if (!object?.is("identifier") || object.text() !== name) continue;
          if (!isAppExpression(object)) continue;
          const property = member.field("property")?.text() ?? "";
          const parent = member.parent();
          if (parent?.is("call_expression") && parent.field("function")?.id() === member.id()) {
            const c = appCall(parent, property);
            calls.push(c);
            if (property === "mount") mountNode ??= c.argNodes[0] ?? null;
          } else if (property === "config") {
            // app.config.a.b = value
            let top = member;
            const path: string[] = [];
            while (top.parent()?.is("member_expression") && top.parent()!.field("object")?.id() === top.id()) {
              top = top.parent()!;
              path.push(top.field("property")?.text() ?? "");
            }
            const assignment = top.parent()?.is("assignment_expression") && top.parent()!.field("left")?.id() === top.id() ? top.parent()! : null;
            if (assignment && path.length) config.push({ node: assignment, path: path.join("."), valueNode: assignment.field("right") });
          }
        }
      }
      calls.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
      apps.push({ node: call, factory, rootNode: rootNode ?? null, propsNode: propsNode ?? null, nameNode, calls, config, mountNode });
    }
  }
  return apps;
}

function appCall(call: SgNode, method: string): AppCall {
  const argNodes = namedChildren(call.field("arguments"));
  const first = argNodes[0];
  const named = ["component", "directive", "provide"].includes(method);
  return { node: call, method, argNodes, name: named && first?.is("string") ? unquote(first.text()) : null };
}
