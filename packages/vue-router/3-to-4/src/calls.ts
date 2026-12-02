// Router APIs Vue Router 4 changed or removed: onReady, addRoutes, match,
// getMatchedComponents, resolve's result, push/replace callbacks,
// currentRoute (now a ref), router.app/mode/history, the router class's
// statics, and what can only be checked by a person.

import type { SgNode } from "codemod/ast-grep";
import { code, replace } from "codemod/ast-edit";

import { fileOf, lineAt, scriptRoots } from "@codemod-models/vue-router-3";

import { emptyPlan, importApi, isFunction, manual, models, namedChildren, paramsOf, strip, type Plan } from "./shared.ts";

const SIMPLE = (node: SgNode | null | undefined) => {
  const n = strip(node);
  return !!n && (n.is("identifier") || n.is("member_expression"));
};
const ABSENT = (node: SgNode | null | undefined) => !node || node.text() === "undefined" || node.text() === "null";

export function callsPlan(root: SgNode): Plan {
  const { v3, v4 } = models();
  const plan = emptyPlan();
  const add = (node: SgNode, edit: ReturnType<typeof replace>) => plan.edits.push({ node, edit });

  for (const call of v3.findRouterCalls(root)) {
    const [first, second, third] = call.argNodes;
    const router = call.receiverNode;
    switch (call.method) {
      case "onReady":
        for (const edit of v4.replaceWithIsReady(call.node, router, first ?? null, second ?? null)) add(call.node, edit);
        break;
      case "addRoutes":
        if (first) for (const edit of v4.replaceWithAddRouteLoop(call.node, router, first)) add(call.node, edit);
        break;
      case "match": {
        if (call.argNodes.length > 2) {
          plan.manual.push(manual(call.node, call.file, call.line, "router.match(raw, current, redirectedFrom)", "Vue Router 4 has only router.resolve(raw, current); drop redirectedFrom"));
          break;
        }
        const property = strip(call.node.field("function"))!.field("property")!;
        add(property, replace(property, "resolve"));
        break;
      }
      case "getMatchedComponents":
        add(call.node, replace(call.node, v4.matchedComponents(router, first ?? null)));
        break;
      case "resolve":
        resolveResult(call, plan);
        break;
      case "push":
      case "replace":
        if (call.argNodes.length > 1 && !(ABSENT(second) && ABSENT(third))) callbacks(call, plan);
        else promiseResult(call, plan);
        break;
    }
  }

  for (const prop of v3.findRouterProperties(root)) {
    const api = `router.${prop.property}`;
    switch (prop.property) {
      case "currentRoute":
        if (prop.written) plan.manual.push(manual(prop.node, prop.file, prop.line, api, "currentRoute is a read-only ref in Vue Router 4"));
        else add(prop.node, v4.readRefValue(prop.node));
        break;
      case "app":
      case "apps":
        plan.manual.push(manual(prop.node, prop.file, prop.line, api, "Vue Router 4 has no router.app; keep the app from createApp() (or set router.app = app yourself after app.use(router))"));
        break;
      case "mode":
      case "fallback":
        plan.manual.push(manual(prop.node, prop.file, prop.line, api, "gone in Vue Router 4; the history (router.options.history) replaces mode"));
        break;
      case "history":
        plan.manual.push(manual(prop.node, prop.file, prop.line, api, "Vue Router 4's history is router.options.history, with a different API (location, state, push, replace, go, listen)"));
        break;
      case "options": {
        const parent = prop.node.parent();
        const key = parent?.is("member_expression") && parent.field("object")?.id() === prop.node.id() ? parent.field("property")?.text() : null;
        if (key === "mode" || key === "base" || key === "fallback") {
          plan.manual.push(manual(prop.node, prop.file, prop.line, `router.options.${key}`, "gone in Vue Router 4; read router.options.history (its base is history.base)"));
        }
        break;
      }
    }
  }

  for (const use of v3.findStaticUses(root)) {
    if (use.member === "START_LOCATION" || use.member === "isNavigationFailure" || use.member === "NavigationFailureType") {
      const { name, edits } = importApi(use.node, use.member);
      for (const edit of edits) add(use.node, edit);
      add(use.node, replace(use.node, name));
    } else if (use.member === "prototype") {
      plan.manual.push(manual(use.node, use.file, use.line, "VueRouter.prototype", "Vue Router 4's router is an object from createRouter(), not a class; patch the router instance instead (and push/replace no longer reject on duplicated or aborted navigations, so a patch that swallows those errors can go)"));
    } else {
      plan.manual.push(manual(use.node, use.file, use.line, `VueRouter.${use.member}`, "Vue Router 4 has no router class to read this from"));
    }
  }

  for (const node of failureTypeReads(root)) {
    plan.manual.push(manual(node, fileOf(node), lineAt(node), "NavigationFailureType.redirected", "a redirect is not a navigation failure in Vue Router 4; check the code that expects one"));
  }

  for (const guard of v3.findComponentGuards(root)) {
    if (!guard.inMixin) continue;
    plan.manual.push(manual(guard.node, guard.file, guard.line, `${guard.kind} in a mixin`, "Vue Router 4 ignores navigation guards in mixins; move it into each component (or onBeforeRouteLeave/onBeforeRouteUpdate in setup)"));
  }

  for (const read of v3.findRouteReads(root)) {
    if (read.property === "matched" && hasParentRead(read.node)) {
      plan.manual.push(manual(read.node, read.file, read.line, "route.matched[i].parent", "route records have no parent in Vue Router 4; use route.matched[i - 1]"));
    }
    const call = read.node.parent()?.parent();
    if ((read.property === "params" || read.property === "query" || read.property === "hash" || read.property === "fullPath") && call?.is("call_expression")) {
      const fn = call.field("function")?.text();
      if (fn === "decodeURIComponent" || fn === "decodeURI") {
        plan.manual.push(manual(read.node, read.file, read.line, `${fn}($route.${read.property})`, "Vue Router 4 decodes params, query and hash already; decoding again breaks values with %"));
      }
    }
  }

  for (const member of historyStateReads(root)) {
    plan.manual.push(manual(member, fileOf(member), lineAt(member), "history.state", "Vue Router 4 keeps its own data in history.state; merge yours in after the navigation: await router.push(...); history.replaceState({ ...history.state, ...mine }, '')"));
  }
  return plan;
}

/** `router.resolve(...)`: Vue Router 4 returns the location itself (with `href`), not `{ location, route, href }`. */
function resolveResult(call: { node: SgNode; argNodes: SgNode[]; file: string; line: number }, plan: Plan): void {
  if (call.argNodes.length > 2) {
    plan.manual.push(manual(call.node, call.file, call.line, "router.resolve(to, current, append)", "Vue Router 4's resolve takes no append; build the path yourself"));
    return;
  }
  const parent = call.node.parent();
  if (parent?.is("member_expression") && parent.field("object")?.id() === call.node.id()) {
    const property = parent.field("property")?.text();
    if (property === "href") return;
    if (property === "route" || property === "resolved" || property === "location") {
      plan.edits.push({ node: parent, edit: replace(parent, code("$CALL", { CALL: call.node })) });
      return;
    }
  }
  plan.manual.push(manual(call.node, call.file, call.line, "router.resolve()", "Vue Router 4 returns the resolved location itself (with href), not { location, route, href, normalizedTo }; read its fields directly"));
}

/** `router.push(to, onComplete, onAbort)` to the promise Vue Router 4 returns, which resolves with a navigation failure (or nothing). */
function callbacks(call: { node: SgNode; method: string; receiverNode: SgNode; argNodes: SgNode[]; file: string; line: number }, plan: Plan): void {
  const [to, onComplete, onAbort] = call.argNodes;
  const complete = ABSENT(onComplete) ? null : onComplete;
  const abort = ABSENT(onAbort) ? null : onAbort;
  const callable = (n: SgNode) => SIMPLE(n) || isFunction(strip(n));
  if ((complete && !callable(complete)) || (abort && !SIMPLE(abort)) || call.argNodes.length > 3) {
    plan.manual.push(manual(call.node, call.file, call.line, `router.${call.method}(to, onComplete, onAbort)`, `Vue Router 4 has no callbacks; use the promise: router.${call.method}(to).then((failure) => ...)`));
    return;
  }
  const values: Record<string, SgNode> = { ROUTER: call.receiverNode, TO: to };
  let body: string;
  if (complete && abort) {
    values.COMPLETE = complete;
    values.ABORT = abort;
    body = "if (failure) ($ABORT)(failure); else ($COMPLETE)($ROUTER.currentRoute.value);";
  } else if (complete) {
    values.COMPLETE = complete;
    body = "if (!failure) ($COMPLETE)($ROUTER.currentRoute.value);";
  } else {
    values.ABORT = abort!;
    body = "if (failure) ($ABORT)(failure);";
  }
  const template = `$ROUTER.${call.method}($TO).then((failure) => { ${body} }${abort ? ", $ABORT" : ""})`;
  plan.edits.push({ node: call.node, edit: replace(call.node, code(template, values)) });
}

/** `router.push(to).then((route) => ...)`: Vue Router 4 resolves with a failure or nothing, not the route. */
function promiseResult(call: { node: SgNode; method: string; file: string; line: number }, plan: Plan): void {
  const member = call.node.parent();
  if (!member?.is("member_expression") || member.field("property")?.text() !== "then") return;
  const thenCall = member.parent();
  const handler = strip(namedChildren(thenCall?.field("arguments"))[0]);
  if (!handler || !isFunction(handler) || paramsOf(handler).length === 0) return;
  plan.manual.push(manual(call.node, call.file, call.line, `router.${call.method}().then(route => ...)`, "Vue Router 4's push/replace resolve with a navigation failure (or undefined), not the route; read router.currentRoute.value instead"));
}

function hasParentRead(node: SgNode): boolean {
  let current: SgNode | null = node;
  for (let i = 0; i < 3 && current; i++) {
    const parent: SgNode | null = current.parent();
    if (!parent) return false;
    if (parent.is("member_expression") && parent.field("property")?.text() === "parent") return true;
    if (!parent.is("subscript_expression") && !parent.is("member_expression")) return false;
    current = parent;
  }
  return false;
}

function failureTypeReads(root: SgNode): SgNode[] {
  const { v3 } = models();
  return scriptRoots(root)
    .flatMap((s) => s.findAll({ rule: { kind: "member_expression" } }))
    .filter((m) => m.field("property")?.text() === "redirected" && (v3.apiOf(m.field("object")) ?? "").endsWith("NavigationFailureType"));
}

function historyStateReads(root: SgNode): SgNode[] {
  const { v3 } = models();
  if (!v3.findRouterCalls(root).length && !v3.findRouters(root).length) return [];
  return scriptRoots(root)
    .flatMap((s) => s.findAll({ rule: { kind: "member_expression" } }))
    .filter((m) => m.field("property")?.text() === "state" && /^(window\.)?history$/.test(m.field("object")?.text() ?? ""));
}

