import { axum } from "@codemod-models/axum-0.8";
import { rustCallToken, type Reach, type RustUse } from "@codemod-models/crypto-inventory-1";
import { parse, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";
import { callGraph, entryPoints, symbols } from "codemod/semantic";
import { isRustTestContext, isTestPath, rustAssertOperand } from "./test-context.ts";

const loc = (node: SgNode) => ({ file: node.getRoot().relativeFilename(), line: node.range().start.line + 1 });
const nameOf = (node: SgNode) => node.field("name")?.text() ?? (node.is("closure_expression") ? "<closure>" : node.is("async_block") ? "<async block>" : "<module>");
function ownerOf(node: SgNode): SgNode | undefined {
  for (const item of node.ancestors()) {
    if (item.is("function_item") || item.is("closure_expression")) return item;
    if (!item.is("async_block")) continue;
    const parent = item.parent();
    // `|| async { ... }` hands the future to the closure's caller, as Axum handlers do.
    if (parent?.is("closure_expression")) return parent;
    if (!parent?.is("await_expression")) return item; // A deferred future is not its enclosing function.
  }
}
const empty = (status: string, from: string): Reach => ({ status, from, functions: [], entries: [] });
const failed = (error: unknown, from: string) => empty(`error: ${String(error).slice(0, 160)}`, from);
const testContext = (node: SgNode) => isTestPath(loc(node).file) || isRustTestContext(node);
const TEST_GATE = /#\[\s*cfg\s*\(\s*test\s*\)\s*\]/;

// The Rust provider matches written decorator paths, not the names of imported aliases.
const RULES = [
  { kind: "handler", decorators: ["delete", "get", "head", "options", "patch", "post", "put", "route", "routes", "trace"].map((name) => `actix_web::${name}`) },
  { kind: "handler", decorators: ["poem::handler"] },
];

type Site = Pick<RustUse, "file" | "line" | "column" | "inFunction" | "method" | "proposed" | "testContext"> & {
  reach?: { readonly status: string };
};

/** Add reach to the surviving Rust call sites without changing their classification. */
export function attachRustReach(scans: readonly { file: string; uses: readonly Site[] }[]): void {
  const byFile = new Map<string, Site[]>();
  for (const { uses } of scans) for (const use of uses) {
    if (use.proposed === "rejected" || use.proposed === "out_of_scope") continue;
    const group = byFile.get(use.file) ?? [];
    group.push(use);
    byFile.set(use.file, group);
  }
  if (!byFile.size) return;

  const semantic = (() => {
    try {
      return { callers: callGraph("rust").callers, outside: entryPoints("rust", { rules: RULES }) };
    } catch (error) {
      return { error };
    }
  })();

  // Routes and findings can be in different files. The Axum model resolves the router receiver,
  // routing constructor, and handler, rather than treating any `.route` or `get` as an entry.
  const roots = new Map<string, SgNode>();
  const axumEntries = new Map<string, string[]>();
  for (const { file } of scans) {
    try {
      const text = files.read(file);
      const hasRoutes = /\broute\b/.test(text);
      if (!byFile.has(file) && !hasRoutes) continue;
      const root = parse({ path: file, text }, { language: "rust" }).root();
      if (byFile.has(file)) roots.set(file, root);
      if (!hasRoutes) continue;
      const model = axum({ checkVersion: false });
      for (const route of model.findRoutes(root)) {
        if (testContext(route.node)) continue;
        for (const method of route.methodRouter?.routes ?? []) {
          if (method.service) continue;
          const handler = model.handlerOf(method.handlerNode).fnNode;
          if (!handler) continue;
          const key = handler.key();
          const reason = `Axum ${method.methods.join("/")} handler`;
          axumEntries.set(key, [...new Set([...(axumEntries.get(key) ?? []), reason])]);
        }
      }
    } catch {
      // Don't lose graph reach for other files when a framework lookup fails.
    }
  }

  const reachByOwner = new Map<string, Reach>();
  const recoveredSites = new Map<string, SgNode[]>();

  function sitesFor(site: SgNode, caller: SgNode, target: SgNode, via: string): SgNode[] {
    if (!site.is("block") || (via !== "direct" && via !== "method") || !TEST_GATE.test(site.text())) return [site];
    const key = `${site.key()}→${target.key()}`;
    const cached = recoveredSites.get(key);
    if (cached) return cached;
    // For an attributed expression Rust can return the containing block as the site.
    // Recover only calls whose callee resolves to the exact graph target.
    const definition = symbols("rust").definition;
    const calls = site.findAll({ rule: { kind: "call_expression" } }).filter((call) => {
      if (!ownerOf(call)?.equals(caller)) return false;
      let callee = call.field("function");
      if (callee?.is("generic_function")) callee = callee.field("function");
      const token = callee?.field("field") ?? callee?.field("name") ?? callee;
      return token && definition.get(token)?.some(({ node }) => node.equals(target) || node.parent()?.equals(target));
    });
    recoveredSites.set(key, calls);
    return calls;
  }

  const reasonsByNode = new Map<string, { test: boolean; reason: string[] }>();
  const reasonsOf = (node: SgNode) => {
    const key = node.key();
    const cached = reasonsByNode.get(key);
    if (cached) return cached;
    const entries = semantic.outside?.get(node) ?? [];
    const testReasons = entries.filter(({ kind }) => kind === "test" || kind === "bench");
    const result = testContext(node) || testReasons.length
      ? { test: true, reason: testReasons.length ? testReasons.map(({ kind, label }) => `${kind} ${label}`) : [`test context: ${nameOf(node)}`] }
      : { test: false, reason: [...entries.map(({ kind, label }) => `${kind} ${label}`), ...(axumEntries.get(key) ?? [])] };
    reasonsByNode.set(key, result);
    return result;
  };

  function reachOf(fn: SgNode): Reach {
    const from = nameOf(fn);
    if (!semantic.callers) return failed(semantic.error, from);
    try {
      type Hop = { node: SgNode; from?: Hop; site?: SgNode; via?: string; depth: number; test: boolean };
      const start: Hop = { node: fn, depth: 0, test: reasonsOf(fn).test };
      const queue = [start];
      const seen = new Set([`${fn.key()}:${start.test}`]);
      const functions = new Map<string, Reach["functions"][number]>();
      const production: Reach["entries"] = [];
      const tests: Reach["entries"] = [];
      let nonTestBoundary = false;
      // Visit each function once per path kind. A shorter cfg(test) edge must not hide a
      // longer production path from the same entry point.
      for (let i = 0; i < queue.length; i++) {
        const hop = queue[i]!;
        const { node, depth, test } = hop;
        const key = node.key();
        const root = reasonsOf(node);
        const incoming = semantic.callers.get(node) ?? [];
        const reason = test && !root.test
          ? root.reason.length ? root.reason.map((label) => `test path from ${label}`) : !incoming.length ? ["test-gated call"] : []
          : root.reason;
        if (!functions.has(key) || !test) {
          functions.set(key, { ...loc(node), name: nameOf(node), via: hop.via ?? null, root: !incoming.length, entryPoint: reason });
        }
        if (!test && (!incoming.length || depth === 6)) nonTestBoundary = true;
        const entries = test ? tests : production;
        if (reason.length && entries.length < 5) {
          const chain: Reach["entries"][number]["chain"] = [];
          for (let at: Hop | undefined = hop; at; at = at.from) {
            chain.push({ ...loc(at.node), name: nameOf(at.node), callSite: at.site ? loc(at.site) : null });
          }
          entries.push({ reason, chain });
        }
        if (depth === 6) continue;
        for (const edge of incoming) {
          const sites = sitesFor(edge.site, edge.node, node, edge.via);
          if (!sites.length) {
            // The caller is real, but the graph did not locate the call through the test gate.
            // Don't promote this path to a production (or test-only) entry point.
            nonTestBoundary = true;
            const callerKey = edge.node.key();
            if (!functions.has(callerKey)) functions.set(callerKey, { ...loc(edge.node), name: nameOf(edge.node), via: edge.via, root: !semantic.callers.get(edge.node)?.length, entryPoint: [] });
          }
          for (const site of sites) {
            const testPath = test || reasonsOf(edge.node).test || testContext(site);
            const id = `${edge.node.key()}:${testPath}`;
            if (seen.has(id)) continue;
            if (queue.length >= 5_000) return failed("Rust reach exceeded 5,000 caller states", from);
            seen.add(id);
            queue.push({ node: edge.node, from: hop, site, via: edge.via, depth: depth + 1, test: testPath });
          }
        }
      }
      const testOnly = start.test || (!production.length && !nonTestBoundary && tests.length > 0);
      return {
        status: testOnly ? "test-only" : functions.size > 1 ? "callers-found" : "no-callers",
        from,
        functions: [...functions.values()].slice(0, 40),
        entries: testOnly ? tests : production,
      };
    } catch (error) {
      return failed(error, from);
    }
  }

  for (const [file, uses] of byFile) {
    const exact = new Map<string, SgNode>();
    const lines = new Map<number, SgNode[]>();
    for (const call of roots.get(file)?.findAll({ rule: { kind: "call_expression" } }) ?? []) {
      const at = rustCallToken(call).range().start;
      const line = at.line + 1;
      exact.set(`${line}:${at.column + 1}`, call);
      const group = lines.get(line) ?? [];
      group.push(call);
      lines.set(line, group);
    }
    if (uses.some((use) => use.testContext)) {
      for (const macro of roots.get(file)?.findAll({ rule: { kind: "macro_invocation" } }) ?? []) {
        const token = rustAssertOperand(macro);
        if (!token) continue;
        const at = token.range().start;
        exact.set(`${at.line + 1}:${at.column + 1}`, token);
      }
    }
    for (const use of uses) {
      // The legacy gap pass records only a line. Never choose arbitrarily among owners.
      const candidates = use.column === undefined
        ? (lines.get(use.line) ?? []).filter((call) => !use.method || rustCallToken(call).text() === use.method)
        : [exact.get(`${use.line}:${use.column}`)].filter((call): call is SgNode => Boolean(call));
      const owners = candidates.map((call) => ownerOf(call));
      const fn = owners[0];
      const testSite = candidates.length > 0 && candidates.every(testContext);
      if (testSite) use.testContext = true;
      if (!candidates.length || owners.some((owner) => owner?.key() !== fn?.key())) {
        use.reach ??= empty("unknown", use.inFunction);
      } else if (testSite && (!fn || !testContext(fn))) {
        // A cfg-gated statement in a production function is not itself production reach.
        use.reach = empty("test-only", fn ? nameOf(fn) : "<module>");
      } else if (!fn) {
        use.reach = empty("top-level", "<module>");
      } else {
        const key = fn.key();
        let reach = reachByOwner.get(key);
        if (!reach) {
          reach = reachOf(fn);
          reachByOwner.set(key, reach);
        }
        use.reach = reach;
      }
    }
  }
}
