import { code, createFile, ensureImport, insertAfter, remove, replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";
import type { SgNode } from "codemod/ast-grep";
import { fileForRoutePath, findRouteDefinitions, setRouteOption, tanstackRouter } from "@codemod-models/tanstack-router-1";
import { startApiOf } from "./bindings.ts";
import { joinPath, type StartApis, type StartProject } from "./project.ts";
import type { Middleware, ServerFn, ServerRoute } from "./read.ts";

function where(node: SgNode): string {
  return `${node.getRoot().filename()}:${node.range().start.line + 1}`;
}

/** The Start package a project imports server route APIs from (`@tanstack/start` in its vinxi era). */
function startPackage(project: StartProject): string {
  return project.packageName;
}

function routerPackage(project: StartProject): string {
  return project.router.packageName;
}

/**
 * Renames a server function's or middleware's validator method to the one
 * `to` names, by default the one the project's Start version takes:
 * `.inputValidator()` (1.132 to 1.170.14) or `.validator()`.
 */
export function migrateValidator(target: ServerFn | Middleware, to: StartApis["validator"]): CommitChange[] {
  if (!target.validatorNameNode || target.validatorMethod === to) return [];
  return [replace(target.validatorNameNode, to)];
}

type Edit = { startPos: number; endPos: number; insertedText: string };

/** The UTF-16 index of byte offset `byte` in `source`. */
function charIndex(source: string, byte: number): number {
  let bytes = 0;
  for (let i = 0; i < source.length; i++) {
    if (bytes >= byte) return i;
    const c = source.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return source.length;
}

/**
 * Removes a statement, and the blank line it would leave doubled: `remove()`
 * takes the statement's own lines, so a statement between two blank lines
 * leaves both.
 */
function removeStatement(node: SgNode): CommitChange {
  const edit = remove(node) as unknown as Edit;
  const source = node.getRoot().source();
  const before = source.slice(0, charIndex(source, edit.startPos));
  const after = source.slice(charIndex(source, edit.endPos));
  if ((before === "" || before.endsWith("\n\n")) && after.startsWith("\n")) edit.endPos += 1;
  else if (after === "" && before.endsWith("\n\n")) edit.startPos -= 1;
  return edit as unknown as CommitChange;
}

/** The import `api` came in by, and whether removing it takes the whole statement. */
function startImportOf(root: SgNode, api: string): { node: SgNode; whole: boolean } | null {
  for (const imp of root.findAll({ rule: { kind: "import_statement" } })) {
    const specs = imp.findAll({ rule: { kind: "import_specifier" } });
    const spec = specs.find((s) => startApiOf(s.field("alias") ?? s.field("name")) === api);
    if (!spec) continue;
    const others = imp.find({ rule: { kind: "namespace_import" } }) || imp.find({ rule: { kind: "import_clause" } })?.children().some((c) => c.kind() === "identifier");
    return specs.length === 1 && !others ? { node: imp, whole: true } : { node: spec, whole: false };
  }
  return null;
}

/** `{ handlers }` or `{ middleware, handlers }` for a v1 file route's `server` option. */
function serverOption(route: ServerRoute, indent: string): string {
  if (!route.handlersNode) throw new Error(`migrateServerRoute(): the server route at ${where(route.node)} has no handlers`);
  if (route.handlersNode.kind() !== "object") {
    throw new Error(
      `migrateServerRoute(): the server route at ${where(route.node)} builds its handlers with a function; the model only moves an object of handlers. Write it as { GET: ..., POST: ... } first.`,
    );
  }
  const reindent = (node: SgNode) => {
    const [first, ...rest] = node.text().split("\n");
    // Later lines keep their indent relative to the line the node starts on.
    const line = node.getRoot().root().text().split("\n")[node.range().start.line] ?? "";
    const base = line.length - line.trimStart().length;
    return [first, ...rest.map((l) => (l.trim() ? indent + "  " + l.slice(Math.min(base, l.length - l.trimStart().length)) : l))].join("\n");
  };
  const parts = [];
  if (route.middlewaresNode) parts.push(`${indent}  middleware: ${reindent(route.middlewaresNode)},`);
  parts.push(`${indent}  handlers: ${reindent(route.handlersNode)},`);
  return `{\n${parts.join("\n")}\n${indent}}`;
}

/**
 * Moves a server route written for an earlier Start (`createServerFileRoute`
 * from 1.121 to 1.131, or the vinxi era's `createAPIFileRoute`) to the
 * `server: { handlers }` option of the file's `createFileRoute()` (1.132 on).
 * When the file has no `Route`, the server route's declaration becomes one.
 */
export function migrateServerRoute(route: ServerRoute, project: StartProject): CommitChange[] {
  if (route.kind === "handlers") return [];
  if (!route.id || !route.idNode) throw new Error(`migrateServerRoute(): the server route at ${where(route.node)} has no literal id`);
  if (!route.declarationNode) {
    throw new Error(`migrateServerRoute(): the server route at ${where(route.node)} isn't a declaration (export const ServerRoute = ...); move it by hand`);
  }
  const root = route.node.getRoot().root();
  const api = route.kind === "server-file-route" ? "createServerFileRoute" : "createAPIFileRoute";
  const changes: CommitChange[] = [];
  const startImport = startImportOf(root, api);
  const existing = findRouteDefinitions(root).find((d) => d.kind === "file");
  if (existing) {
    if (existing.id !== route.id) {
      throw new Error(`migrateServerRoute(): ${where(route.node)} declares server route '${route.id}' beside route '${existing.id}'; they must be the same route`);
    }
    if (!existing.optionsNode || existing.optionsNode.kind() !== "object") {
      throw new Error(`migrateServerRoute(): the route at ${where(existing.node)} has no inline options object to add 'server' to`);
    }
    changes.push(...setRouteOption(existing, "server", serverOption(route, "")));
    changes.push(removeStatement(route.declarationNode));
    if (startImport) changes.push(startImport.whole ? removeStatement(startImport.node) : remove(startImport.node));
    return changes;
  }
  const { name, edit } = ensureImport(root, { from: routerPackage(project), name: "createFileRoute" });
  const q = route.idNode.text()[0];
  // Replacing the name and the value, not the statement, keeps the file's semicolon style.
  const declarator = route.node.parent()!;
  changes.push(replace(declarator.field("name")!, "Route"));
  changes.push(replace(route.node, code(`${name}(${q}${route.id}${q})({\n  server: ${serverOption(route, "  ")},\n})`)));
  if (startImport?.whole && edit && touches(edit as unknown as Edit, startImport.node)) {
    // ensureImport() adds after the last import; when that is the import going away, the new import takes its place.
    const source = startImport.node.field("source")!.text();
    const spec = name === "createFileRoute" ? name : `createFileRoute as ${name}`;
    const semi = startImport.node.text().endsWith(";") ? ";" : "";
    changes.push(replace(startImport.node, `import { ${spec} } from ${source[0]}${routerPackage(project)}${source[0]}${semi}`));
    return changes;
  }
  if (edit) changes.push(edit);
  if (startImport) changes.push(startImport.whole ? removeStatement(startImport.node) : remove(startImport.node));
  return changes;
}

function touches(edit: Edit, node: SgNode): boolean {
  const { start, end } = node.range();
  return edit.startPos <= end.index && edit.endPos >= start.index;
}

export interface AddServerRouteOptions {
  /** File extension; default `ts`. */
  extension?: "ts" | "tsx" | "js" | "jsx";
}

/**
 * Creates a route file that answers HTTP methods, in the shape the project's
 * Start version takes. `handlers` maps each method to its handler as code.
 */
export function addServerRoute(project: StartProject, routePath: string, handlers: Record<string, string>, options: AddServerRouteOptions = {}): CommitChange[] {
  const methods = Object.entries(handlers);
  if (methods.length === 0) throw new Error(`addServerRoute('${routePath}'): give at least one method's handler`);
  const config = project.router.config;
  const naming = { indexToken: config.indexToken, routeToken: config.routeToken, ignorePrefix: config.routeFileIgnorePrefix };
  const { file, id } = fileForRoutePath(routePath, naming, { extension: options.extension ?? "ts" });
  const check = tanstackRouter({ config: project.routerConfig, project: project.dir, checkVersion: false }).canAddRoute(routePath);
  if (!check.ok) throw new Error(`addServerRoute('${routePath}'): ${check.reason}`);
  const path = joinPath(config.routesDirectory, file);
  const q = config.quoteStyle === "double" ? '"' : "'";
  const semi = config.semicolons ? ";" : "";
  const body = (indent: string) => methods.map(([m, h]) => `${indent}${m}: ${h.replaceAll("\n", `\n${indent}`)},`).join("\n");
  let text: string;
  switch (project.apis.serverRoutes) {
    case "server.handlers":
      text = `import { createFileRoute } from ${q}${routerPackage(project)}${q}${semi}\n\nexport const Route = createFileRoute(${q}${id}${q})({\n  server: {\n    handlers: {\n${body("      ")}\n    },\n  },\n})${semi}\n`;
      break;
    case "createServerFileRoute":
      text = `import { createServerFileRoute } from ${q}${startPackage(project)}/server${q}${semi}\n\nexport const ServerRoute = createServerFileRoute(${q}${id}${q}).methods({\n${body("  ")}\n})${semi}\n`;
      break;
    case "createAPIFileRoute":
      text = `import { createAPIFileRoute } from ${q}${startPackage(project)}/api${q}${semi}\n\nexport const APIRoute = createAPIFileRoute(${q}${id}${q})({\n${body("  ")}\n})${semi}\n`;
      break;
  }
  return [createFile(path, text)];
}

export interface AddServerFnOptions {
  method?: "GET" | "POST";
  /** The validator, as code. */
  validator?: string;
  /** Middleware, as code (an array expression). */
  middleware?: string;
  /** The handler, as code. */
  handler: string;
  /** Export it; default true. */
  exported?: boolean;
}

/**
 * Adds `const <name> = createServerFn(...)` at the end of `root`'s file, with
 * the validator method the project's Start version takes.
 */
export function addServerFn(root: SgNode, project: StartProject, name: string, options: AddServerFnOptions): CommitChange[] {
  const file = root.getRoot().root();
  if (file.findAll({ rule: { kind: "variable_declarator" } }).some((d) => d.field("name")?.text() === name)) {
    throw new Error(`addServerFn('${name}'): ${file.getRoot().filename()} already declares ${name}`);
  }
  const changes: CommitChange[] = [];
  const { name: create, edit } = ensureImport(file, { from: startPackage(project), name: "createServerFn" });
  if (edit) changes.push(edit);
  const q = project.router.config.quoteStyle === "double" ? '"' : "'";
  let chain = `${create}(${options.method && options.method !== "GET" ? `{ method: ${q}${options.method}${q} }` : ""})`;
  if (options.middleware) chain += `\n  .middleware(${options.middleware})`;
  if (options.validator) chain += `\n  .${project.apis.validator}(${options.validator})`;
  chain += `\n  .handler(${options.handler})`;
  const semi = project.router.config.semicolons ? ";" : "";
  const statement = `${options.exported === false ? "" : "export "}const ${name} = ${chain}${semi}`;
  const last = file.children().filter((c) => c.isNamed()).at(-1);
  if (!last) throw new Error(`addServerFn('${name}'): ${file.getRoot().filename()} is empty; create it with createFile()`);
  const insert = insertAfter(last, statement) as unknown as Edit;
  // A blank line between the new declaration and what is above it.
  if (!insert.insertedText.startsWith("\n\n")) insert.insertedText = `\n${insert.insertedText}`;
  changes.push(insert as unknown as CommitChange);
  return changes;
}
