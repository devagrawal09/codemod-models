// Per-file rewrites of app code: Next.js modules, server actions, React.cache.
import type { SgNode } from "codemod/ast-grep";
import { ensureImport, insertAfter, remove, replace, type Edit } from "codemod/ast-edit";

import { relativeImport } from "./emit.ts";

/** Where each Next.js-only module goes: a support module under src/start/, or another package. */
export const MODULE_MAP: Record<string, { support: string } | { module: string }> = {
  next: { support: "metadata" },
  "next/navigation": { support: "next/navigation" },
  "next/link": { support: "next/link" },
  "next/headers": { support: "next/headers" },
  "next/server": { support: "next/server" },
  "next/dynamic": { support: "next/dynamic" },
  "next/image": { support: "next/image" },
  "next/script": { support: "next/script" },
  "next/error": { support: "next/error" },
  "next/font/local": { support: "next/font" },
  "next/font/google": { support: "next/font-google" },
  "next/form": { support: "next/form" },
  "next/cache": { support: "next/cache" },
  "geist/font/mono": { support: "geist/font" },
  "geist/font/sans": { support: "geist/font" },
  "next/og": { module: "@vercel/og" },
  "server-only": { module: "@tanstack/react-start/server-only" },
  "client-only": { module: "@tanstack/react-start/client-only" },
};

/** The specifier `file` uses for a module of the map, or null when the map doesn't cover it. */
export function mappedSpecifier(file: string, specifier: string, supportDir: string): string | null {
  const target = MODULE_MAP[specifier];
  if (!target) return null;
  return "module" in target ? target.module : relativeImport(file, `${supportDir}/${target.support}.ts`);
}

/** Module specifier strings in imports, re-exports, `import()` and `vi.mock()`/`jest.mock()`. */
function specifierStrings(root: SgNode): SgNode[] {
  const out: SgNode[] = [];
  for (const statement of root.findAll({ rule: { any: [{ kind: "import_statement" }, { kind: "export_statement" }] } })) {
    const source = statement.field("source");
    if (source) out.push(source);
  }
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const fn = call.field("function");
    const name = fn?.text() ?? "";
    if (!/^(import|require|vi\.mock|vi\.doMock|vi\.importActual|jest\.mock|jest\.requireActual)$/.test(name)) continue;
    const first = call.field("arguments")?.children().find((c) => c.kind() === "string");
    if (first) out.push(first);
  }
  return out;
}

export function rewriteModules(root: SgNode, file: string, supportDir: string): Edit[] {
  const edits: Edit[] = [];
  for (const string of specifierStrings(root)) {
    const text = string.text();
    const mapped = mappedSpecifier(file, text.slice(1, -1), supportDir);
    if (mapped) edits.push(replace(string, `${text[0]}${mapped}${text[0]}`));
  }
  return edits;
}

/** The module-level directive (`"use client"`, `"use server"`), or null. */
export function directiveOf(root: SgNode): { node: SgNode; value: string } | null {
  for (const child of root.children()) {
    if (child.kind() === "comment") continue;
    if (child.kind() !== "expression_statement") return null;
    const string = child.children().find((c) => c.kind() === "string");
    if (!string || child.children().filter((c) => c.kind() !== ";").length !== 1) return null;
    return { node: child, value: string.text().slice(1, -1) };
  }
  return null;
}

interface Action {
  name: string;
  /** The export, to replace. */
  node: SgNode;
  /** `const <name>$action = SERVER_ONLY(<the function>)`, with SERVER_ONLY replaced by the import's local name. */
  innerText: string;
  arity: number;
}

function actionsOf(root: SgNode): Action[] {
  const actions: Action[] = [];
  for (const statement of root.children().filter((c) => c.kind() === "export_statement")) {
    const declaration = statement.field("declaration");
    if (!declaration) continue;
    if (declaration.kind() === "function_declaration") {
      const name = declaration.field("name")!.text();
      const params = declaration.field("parameters")!;
      actions.push({ name, node: statement, innerText: `const ${name}$action = SERVER_ONLY(${declaration.text()});`, arity: parameterCount(params) });
    } else if (declaration.kind() === "lexical_declaration") {
      // Next.js only lets a "use server" module export async functions, so a value the workflow can't
      // read (`authActionClient.action(...)`) is one too; it gets every argument it's called with.
      for (const declarator of declaration.children().filter((c) => c.kind() === "variable_declarator")) {
        const value = declarator.field("value");
        const name = declarator.field("name")!;
        if (!value || name.kind() !== "identifier") continue;
        const isFunction = /^(arrow_function|function_expression|function)$/.test(value.kind());
        const params = isFunction ? (value.field("parameters") ?? value.field("parameter")) : null;
        const arity = isFunction ? (params ? parameterCount(params) : 0) : Number.POSITIVE_INFINITY;
        actions.push({ name: name.text(), node: statement, innerText: `const ${name.text()}$action = SERVER_ONLY(${value.text()});`, arity });
      }
    }
  }
  return actions;
}

function parameterCount(params: SgNode): number {
  if (params.kind() === "identifier") return 1;
  return params.children().filter((c) => /parameter|identifier|pattern/.test(c.kind()) && c.kind() !== "comment").length;
}

/** Whether migrateUseServer turns this module's exports into server functions. */
export function hasServerActions(root: SgNode, isRouteModule: boolean): boolean {
  return directiveOf(root)?.value === "use server" && !isRouteModule && actionsOf(root).length > 0;
}

/**
 * A `"use server"` module's exported functions become server functions that keep their
 * positional call signature. Route modules (pages and layouts) only lose the directive.
 */
export function migrateUseServer(root: SgNode, file: string, supportDir: string, isRouteModule: boolean): Edit[] {
  const directive = directiveOf(root);
  if (directive?.value !== "use server") return [];
  const edits: Edit[] = [remove(directive.node)];
  if (isRouteModule) return edits;
  const actions = actionsOf(root);
  if (!actions.length) return edits;
  const createServerFn = ensureImport(root, { from: "@tanstack/react-start", name: "createServerFn" });
  // The body stays outside the handler, so createServerOnlyFn is what lets Start's compiler drop it (and
  // the server-only imports it uses) from client bundles.
  const createServerOnlyFn = ensureImport(root, { from: "@tanstack/react-start", name: "createServerOnlyFn" });
  const actionsModule = relativeImport(file, `${supportDir}/actions.ts`);
  const serverAction = ensureImport(root, { from: actionsModule, name: "serverAction" });
  const runAction = ensureImport(root, { from: actionsModule, name: "runAction" });
  for (const edit of [createServerFn.edit, createServerOnlyFn.edit, serverAction.edit, runAction.edit]) if (edit) edits.push(edit);
  const replaced = new Set<SgNode>();
  for (const action of actions) {
    if (replaced.has(action.node)) throw new Error(`${file}: export with several server actions in one declaration`);
    replaced.add(action.node);
    const inner = `${action.name}$action`;
    edits.push(
      replace(
        action.node,
        // Start's compiler only splits out a createServerFn that is assigned to a variable.
        `${action.innerText.replace("SERVER_ONLY", createServerOnlyFn.name)}\n\nconst ${action.name}$fn = ${createServerFn.name}({ method: "POST" })\n  .validator((data: unknown[]) => data)\n  .handler(({ data }) => ${runAction.name}(() => ${inner}(...(data as Parameters<typeof ${inner}>))));\n\nexport const ${action.name} = ${serverAction.name}<typeof ${inner}>(${action.name}$fn, ${Number.isFinite(action.arity) ? action.arity : "Infinity"}, ${inner});`,
      ),
    );
  }
  return edits;
}

/** React.cache in server modules becomes the per-request cache, which also memoizes outside a render. */
export function migrateReactCache(root: SgNode, file: string, supportDir: string): Edit[] {
  if (directiveOf(root)?.value === "use client") return [];
  const edits: Edit[] = [];
  const target = relativeImport(file, `${supportDir}/request-cache.ts`);
  let local: string | null = null;
  const useCache = () => {
    if (local) return local;
    const imported = ensureImport(root, { from: target, name: "cache" });
    if (imported.edit) edits.push(imported.edit);
    return (local = imported.name);
  };
  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    if (statement.field("source")?.text().slice(1, -1) !== "react" || statement.text().startsWith("import type")) continue;
    const specifiers = statement.findAll({ rule: { kind: "import_specifier" } });
    const cacheSpecifier = specifiers.find((s) => s.field("name")?.text() === "cache");
    if (cacheSpecifier) {
      const alias = cacheSpecifier.field("alias")?.text() ?? "cache";
      const rest = specifiers.filter((s) => s !== cacheSpecifier).map((s) => s.text());
      const clause = statement.children().find((c) => c.kind() === "import_clause")!;
      const defaultOrNamespace = clause.children().filter((c) => c.kind() === "identifier" || c.kind() === "namespace_import").map((c) => c.text());
      const head = [...defaultOrNamespace, rest.length ? `{ ${rest.join(", ")} }` : ""].filter(Boolean).join(", ");
      const importText = `import { cache${alias === "cache" ? "" : ` as ${alias}`} } from ${JSON.stringify(target)};`;
      edits.push(replace(statement, head ? `import ${head} from "react";\n${importText}` : importText));
      local = alias;
    }
    const namespace = statement.find({ rule: { kind: "namespace_import" } })?.find({ rule: { kind: "identifier" } })?.text();
    const defaultName = statement.children().find((c) => c.kind() === "import_clause")?.children().find((c) => c.kind() === "identifier")?.text();
    for (const name of [namespace, defaultName]) {
      if (!name) continue;
      for (const member of root.findAll({ rule: { kind: "member_expression", pattern: `${name}.cache` } })) {
        edits.push(replace(member, useCache()));
      }
    }
  }
  return edits;
}

/**
 * instrumentation.ts becomes a Nitro runtime plugin: `register()` runs when the server starts (Node.js
 * only, so its NEXT_RUNTIME check goes) and `onRequestError` hangs off Nitro's "error" hook.
 */
export function migrateInstrumentation(root: SgNode): Edit[] {
  const edits: Edit[] = [];
  let register = false;
  let onRequestError = false;
  for (const statement of root.children().filter((c) => c.kind() === "export_statement")) {
    const declaration = statement.field("declaration");
    const name = declaration?.field("name")?.text() ?? declaration?.find({ rule: { kind: "variable_declarator" } })?.field("name")?.text();
    if (name === "register") register = true;
    if (name === "onRequestError") onRequestError = true;
    if (name !== "register" || !declaration) continue;
    for (const check of declaration.findAll({ rule: { kind: "if_statement" } })) {
      const condition = check.field("condition")?.text() ?? "";
      const runtime = /process\.env\.NEXT_RUNTIME\s*===?\s*["'](\w+)["']/.exec(condition)?.[1];
      if (!runtime || !/^\(\s*process\.env\.NEXT_RUNTIME\s*===?\s*["']\w+["']\s*\)$/.test(condition)) continue;
      const consequence = check.field("consequence");
      if (runtime !== "nodejs") {
        edits.push(check.field("alternative") ? replace(check, check.field("alternative")!.children().filter((c) => c.isNamed()).map((c) => c.text()).join("\n")) : remove(check));
        continue;
      }
      const body = consequence?.kind() === "statement_block" ? consequence.children().filter((c) => c.isNamed()).map((c) => c.text()).join("\n") : (consequence?.text() ?? "");
      edits.push(replace(check, body));
    }
  }
  if (!register && !onRequestError) return edits;
  const plugin = ensureImport(root, { from: "nitro", name: "definePlugin" });
  if (plugin.edit) edits.push(plugin.edit);
  const lines = [
    "",
    "// Written by the Next.js to TanStack Start codemod: Nitro runs this plugin when the server starts.",
    `export default ${plugin.name}(async (nitroApp) => {`,
    ...(register ? ["  await register();"] : []),
    ...(onRequestError
      ? [
          '  nitroApp.hooks.hook("error", (error, { event }) => {',
          "    const request = event?.req;",
          "    void onRequestError(",
          "      error,",
          '      { path: request ? new URL(request.url).pathname : "", method: request?.method ?? "", headers: Object.fromEntries(request?.headers ?? []) },',
          '      { routerKind: "App Router", routePath: request ? new URL(request.url).pathname : "", routeType: "render" },',
          "    );",
          "  });",
        ]
      : []),
    "});",
  ];
  const last = root.children().filter((c) => c.kind() !== "comment").at(-1)!;
  edits.push(insertAfter(last, lines.join("\n")));
  return edits;
}

/**
 * `new Worker(new URL("pkg/worker", import.meta.url))`: webpack resolves the bare specifier, Vite only
 * relative ones. Vite's `?worker` import builds the worker and gives a constructor.
 */
export function migrateWorkerUrls(root: SgNode): Edit[] {
  const edits: Edit[] = [];
  for (const created of root.findAll({ rule: { kind: "new_expression" } })) {
    const ctor = created.field("constructor")?.text();
    if (ctor !== "Worker" && ctor !== "SharedWorker") continue;
    const args = created.field("arguments")?.children().filter((c) => c.isNamed()) ?? [];
    const url = args[0];
    if (url?.kind() !== "new_expression" || url.field("constructor")?.text() !== "URL") continue;
    const urlArgs = url.field("arguments")?.children().filter((c) => c.isNamed()) ?? [];
    const specifier = urlArgs[0]?.kind() === "string" ? urlArgs[0].text().slice(1, -1) : null;
    if (!specifier || specifier.startsWith(".") || specifier.startsWith("/") || /^[a-z]+:/.test(specifier) || urlArgs[1]?.text() !== "import.meta.url") continue;
    const base = specifier.split("/").pop()!.replace(/\W+(\w)/g, (_, c: string) => c.toUpperCase()).replace(/^\w/, (c) => c.toUpperCase());
    const imported = ensureImport(root, { from: `${specifier}?${ctor === "Worker" ? "worker" : "sharedworker"}`, default: `${base}${ctor}` });
    if (imported.edit) edits.push(imported.edit);
    edits.push(replace(created, `new ${imported.name}(${args.slice(1).map((a) => a.text()).join(", ")})`));
  }
  return edits;
}
