import type { Edit, SgNode } from "codemod/ast-grep";
import { code, insertAfter, replace } from "codemod/ast-edit";
import { express as express4, type Handler, type Middleware, type Mount, type Route } from "@codemod-models/express-4";
import { planPath, readExpression, regexpLiteral, type ParamRead } from "./paths.ts";

export type Change = Edit;

/** A text replacement found while reading another file, applied when that file is migrated. */
export interface TextEdit {
  file: string;
  start: number;
  end: number;
  kind: string;
  text: string;
}

/** A function Express calls with req and res, found through a registration (maybe in another file). */
export interface HandlerSite {
  file: string;
  start: number;
  kind: "route" | "middleware" | "error" | "param";
}

/** What the first pass reads from one file, for the second pass to apply to whichever file it lands in. */
export interface Gathered {
  edits: TextEdit[];
  handlers: HandlerSite[];
  /** Apps and routers (their creation calls) with a handler that writes to `req.query`. */
  writableQuery: { file: string; start: number }[];
  /** Apps and routers (their creation calls) with a handler that reads `req.query`. */
  readsQuery: { file: string; start: number }[];
  /** Whether a handler that reads `req.query` is registered on an app the model can't trace (an untyped parameter). */
  readsQueryUntraced: boolean;
  /** What no rewrite covers, as `file:line: what to do`. */
  manual: string[];
}

export interface Options {
  /**
   * `"extended"` (default) adds `app.set("query parser", "extended")` to each
   * app when a handler reads `req.query`, keeping Express 4's nested query
   * objects (`?a[b]=1`); `"simple"` takes Express 5's default.
   */
  queryParser?: "extended" | "simple";
}

const fileOf = (node: SgNode) => node.getRoot().filename();
const where = (node: SgNode) => `${fileOf(node)}:${node.range().start.line + 1}`;
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

function stringLiteral(node: SgNode | null | undefined): string | null {
  if (!node?.is("string")) return null;
  const fragments = node.children().filter((c) => c.is("string_fragment") || c.is("escape_sequence"));
  return fragments.map((f) => (f.is("escape_sequence") ? JSON.parse(`"${f.text().replace(/^\\'/, "'")}"`) : f.text())).join("");
}

/** The quote a file writes most of its strings with. */
function quoteOf(root: SgNode): string {
  let single = 0;
  let double = 0;
  for (const s of root.findAll({ rule: { kind: "string" } })) s.text()[0] === "'" ? single++ : double++;
  return single > double ? "'" : '"';
}

function quoteLike(node: SgNode, value: string): string {
  const q = node.text()[0] === "'" ? "'" : '"';
  return q + value.replace(/\\/g, "\\\\").replace(new RegExp(q, "g"), `\\${q}`) + q;
}

const textEdit = (node: SgNode, text: string): TextEdit => ({ file: fileOf(node), start: node.range().start.index, end: node.range().end.index, kind: String(node.kind()), text });

/** The string literals a path argument is written with (itself, or an array's items); null when any is not a literal. */
function pathLiterals(node: SgNode | null): SgNode[] | null {
  if (!node) return [];
  let value: SgNode | null = node;
  while (value?.is("parenthesized_expression")) value = value.children().find((c) => c.isNamed()) ?? null;
  if (value?.is("string")) return [value];
  if (value?.is("array")) {
    const items = value.children().filter((c) => c.isNamed() && !c.is("comment"));
    const strings = items.map((i) => (i.is("string") ? i : null));
    return strings.every(Boolean) ? (strings as SgNode[]) : null;
  }
  return null;
}

/** The static pieces of a computed path (`base + "/:id?"`, `` `${base}/:id?` ``): string literals and template text, or null when it has none. */
function computedPieces(node: SgNode | null): SgNode[] | null {
  if (!node) return null;
  if (node.is("template_string")) return node.children().filter((c) => c.is("string_fragment"));
  if (node.is("binary_expression") && node.field("operator")?.text() === "+") {
    const pieces: SgNode[] = [];
    for (const side of [node.field("left"), node.field("right")]) {
      if (side?.is("string")) pieces.push(side);
      else pieces.push(...(computedPieces(side) ?? []));
    }
    return pieces;
  }
  return null;
}

function paramCount(fn: SgNode): number {
  const params = fn.field("parameters");
  if (params) return params.children().filter((c) => c.isNamed() && !c.is("comment")).length;
  return fn.field("parameter") ? 1 : 0;
}

type Registration = (Route | Middleware | Mount) & { handlerNodes?: SgNode[] };

/**
 * Read one file: its registrations' paths (with the `req.params` reads they
 * change, in any file), `app.del`, `param(":name")`, and the handlers it
 * registers wherever they are defined.
 */
export function gatherFile(root: SgNode): Gathered {
  const model = express4({ checkVersion: false, inferApps: true });
  const out: Gathered = { edits: [], handlers: [], writableQuery: [], readsQuery: [], readsQueryUntraced: false, manual: [] };
  const routes = model.findRoutes(root);
  const middleware = model.findMiddleware(root);
  const mounts = model.findMounts(root);
  const appOfRegistration = new Map<number, SgNode | null>();
  for (const r of [...routes, ...middleware, ...mounts]) appOfRegistration.set(r.node.range().start.index, r.appNode);

  const handlerFns = (reg: Registration): { fn: SgNode; kind: HandlerSite["kind"] }[] => {
    const nodes = "handlerNodes" in reg && reg.handlerNodes ? reg.handlerNodes : [];
    const kind = "method" in reg ? "route" : "middleware";
    return nodes.flatMap((n) => {
      const fn = model.handlerFunction(n);
      return fn ? [{ fn, kind: paramCount(fn) === 4 ? ("error" as const) : kind }] : [];
    });
  };

  for (const reg of [...routes, ...middleware, ...mounts] as Registration[]) {
    const isRoute = "method" in reg;
    const pieces = computedPieces(reg.pathNode);
    if (pieces) {
      // Each static piece of a computed path is rewritten alone, when it reads the same way on its own.
      for (const piece of pieces) {
        const path = piece.is("string") ? stringLiteral(piece) : piece.text();
        if (path === null) continue;
        let plan: ReturnType<typeof planPath>;
        try {
          plan = planPath(path, { end: isRoute });
        } catch {
          plan = { kind: "regexp", literal: "", why: "it doesn't parse on its own" };
        }
        if (plan.kind === "same") continue;
        const reads = plan.kind === "string" && Object.keys(plan.reads).length ? readEdits(model, handlerFns(reg), plan.reads) : [];
        // `base + "*"`: Express 4's whole-path `*` only reads that way alone.
        if (plan.kind === "string" && reads && !Object.values(plan.reads).some((r) => r.slash)) {
          out.edits.push(...reads);
          out.edits.push(textEdit(piece, piece.is("string") ? quoteLike(piece, plan.path) : plan.path.replace(/[`\\]|\$\{/g, (m) => `\\${m}`)));
        } else {
          out.manual.push(`${where(piece)}: the computed path ${reg.pathNode!.text()} has Express 4 syntax Express 5 reads differently; write it for Express 5 (\`/*splat\`, \`{/:param}\`)`);
        }
      }
      continue;
    }
    const literals = pathLiterals(reg.pathNode);
    if (!literals) continue;
    for (const literal of literals) {
      const path = stringLiteral(literal);
      if (path === null) continue;
      let plan = planPath(path, { end: isRoute });
      if (plan.kind === "same") continue;
      if (plan.kind === "string" && Object.keys(plan.reads).length) {
        const reads = readEdits(model, handlerFns(reg), plan.reads);
        if (reads) out.edits.push(...reads);
        else {
          const literal2 = regexpLiteral(path, { end: isRoute });
          plan = literal2 ? { kind: "regexp", literal: literal2, why: "a handler reads req.params as a whole" } : { kind: "regexp", literal: "", why: "a handler reads req.params as a whole" };
        }
      }
      if (plan.kind === "string") out.edits.push(textEdit(literal, quoteLike(literal, plan.path)));
      else if (plan.literal) out.edits.push(textEdit(literal, plan.literal));
      else out.manual.push(`${where(literal)}: ${path} can't be written for Express 5 (${plan.why}, and a param name isn't a valid RegExp group name)`);
    }
  }

  for (const route of routes) {
    if (route.methodName !== "del") continue;
    const property = route.node.field("function")?.field("property");
    if (property) out.edits.push(textEdit(property, "delete"));
  }

  for (const param of model.findParams(root)) {
    if (!param.names) {
      out.manual.push(`${where(param.node)}: ${param.node.text().split("\n")[0]}: Express 5 removed param(fn); check the value inside the param(name, fn) callbacks instead`);
      continue;
    }
    if (param.colon) for (const literal of pathLiterals(param.nameNode) ?? []) {
      const name = stringLiteral(literal);
      if (name?.startsWith(":")) out.edits.push(textEdit(literal, quoteLike(literal, name.slice(1))));
    }
  }

  for (const handler of model.findHandlers(root)) {
    const kind: HandlerSite["kind"] = handler.kind === "typed" ? (handler.errNode ? "error" : "route") : handler.kind;
    out.handlers.push({ file: fileOf(handler.node), start: handler.node.range().start.index, kind });
    const uses = model.findRequestUses(handler);
    const reads = uses.some((u) => u.member === "query");
    const writes = uses.some((u) => u.member === "query" && u.written);
    if (!reads) continue;
    for (const registration of handler.registrationNodes) {
      const callee = registration.field("function");
      const app = appOfRegistration.get(registration.range().start.index) ?? (callee?.is("member_expression") ? (model.appOf(callee.field("object")!)?.node ?? null) : null);
      const site = app ? { file: fileOf(app), start: app.range().start.index } : null;
      if (site) out.readsQuery.push(site);
      else out.readsQueryUntraced = true;
      if (writes && site) out.writableQuery.push(site);
      else if (writes) out.manual.push(`${where(registration)}: a handler changes req.query, which Express 5 parses again on every read; give it a variable of its own`);
    }
  }
  return out;
}

/** Edits turning each handler's `req.params[0]` (and friends) into their Express 5 form; null when a handler reads `req.params` whole. */
function readEdits(model: ReturnType<typeof express4>, fns: { fn: SgNode; kind: HandlerSite["kind"] }[], reads: Record<string, ParamRead>): TextEdit[] | null {
  const edits: TextEdit[] = [];
  for (const { fn, kind } of fns) {
    const handler = model.asHandler(fn, kind === "error" ? "error" : kind);
    for (const use of model.findRequestUses(handler)) {
      if (use.member !== "params") continue;
      if (use.key === null) {
        // `req.params` alone: read as a whole (passed on, spread, iterated) unless it's `const { id } = req.params` of unchanged keys.
        const parent = use.node.parent();
        const pattern = parent?.is("variable_declarator") ? parent.field("name") : null;
        if (pattern?.is("object_pattern") && !pattern.children().some((p) => (p.is("shorthand_property_identifier_pattern") ? p.text() : (p.field("key")?.text() ?? "")) in reads)) continue;
        return null;
      }
      const read = reads[String(use.key)];
      if (!read || use.written) continue;
      edits.push(textEdit(use.node, grouped(use.node, readExpression(`${use.reqNode.text()}.params`, read))));
    }
  }
  return edits;
}

/** Find the node a text edit or site recorded, by kind and range. */
function nodeAt(root: SgNode, kind: string, start: number, end?: number): SgNode | null {
  let nodes: SgNode[];
  try {
    nodes = root.findAll({ rule: { kind } });
  } catch {
    // A kind this file's grammar doesn't have (`function` in TypeScript).
    return null;
  }
  return nodes.find((n) => n.range().start.index === start && (end === undefined || n.range().end.index === end)) ?? null;
}

const FUNCTION_KINDS = ["arrow_function", "function_expression", "function", "function_declaration", "method_definition", "generator_function", "generator_function_declaration"];

function functionAt(root: SgNode, start: number): SgNode | null {
  for (const kind of FUNCTION_KINDS) {
    const found = nodeAt(root, kind, start);
    if (found) return found;
  }
  return null;
}

/** Wrap in parentheses unless the node sits where any expression reads unambiguously. */
function grouped(node: SgNode, text: string): string {
  const parent = node.parent();
  if (!parent) return text;
  if (parent.is("arguments") || parent.is("variable_declarator") || parent.is("expression_statement") || parent.is("return_statement") || parent.is("array") || parent.is("pair")) return text;
  if (parent.is("assignment_expression") && parent.field("right")?.key() === node.key()) return text;
  return `(${text})`;
}

const PLURAL: Record<string, string> = { acceptsCharset: "acceptsCharsets", acceptsEncoding: "acceptsEncodings", acceptsLanguage: "acceptsLanguages" };

/** Rewrites inside one handler: `req.param()`, the singular `req.accepts*()`, `req.host`, Express 4's response argument orders, `res.sendfile()`, `"back"`. */
export function migrateHandler(handler: Handler, pathName: () => string = () => "path"): { changes: Change[]; manual: string[] } {
  const model = express4({ checkVersion: false });
  const changes: Change[] = [];
  const manual: string[] = [];
  for (const use of model.findRequestUses(handler)) {
    const req = use.reqNode.text();
    if (use.member === "param" && use.called) {
      const [name, fallback] = use.argNodes;
      const literal = stringLiteral(name);
      let access: string | null = null;
      if (literal !== null && IDENTIFIER.test(literal)) access = `.${literal}`;
      else if (name && (name.is("string") || name.is("identifier") || name.is("number"))) access = `[${name.text()}]`;
      if (!access) {
        manual.push(`${where(use.node)}: req.param() is gone in Express 5; read req.params, req.body or req.query`);
        continue;
      }
      const optional = access.startsWith(".") ? `?${access}` : `?.${access}`;
      const chain = `${req}.params${access} ?? ${req}.body${optional} ?? ${req}.query${access}${fallback ? " ?? $FALLBACK" : ""}`;
      changes.push(replace(use.node, code(grouped(use.node, chain), { FALLBACK: fallback })));
    } else if (use.member === "body" && use.keyNode !== null && !use.written && !use.called) {
      // Express 5's body parsers leave req.body undefined when they don't parse a request (Express 4 set {}).
      const object = use.node.field("object");
      const own = object?.is("member_expression") && object.field("property")?.text() === "body" ? object : null;
      if (own && use.node.is("member_expression") && !use.node.text().slice(own.text().length).startsWith("?.")) {
        changes.push(replace(use.node, code(`$BODY?.${use.node.field("property")!.text()}`, { BODY: own })));
      } else if (own && use.node.is("subscript_expression") && !use.node.text().slice(own.text().length).startsWith("?.")) {
        changes.push(replace(use.node, code("$BODY?.[$KEY]", { BODY: own, KEY: use.node.field("index") })));
      }
    } else if (use.called && PLURAL[use.member]) {
      const property = use.node.field("function")?.field("property");
      if (property) changes.push(replace(property, PLURAL[use.member]));
    } else if (use.member === "host" && !use.called && !use.written) {
      const property = use.node.field("property");
      if (property) changes.push(replace(property, "hostname"));
    }
  }
  const back = (resNode: SgNode) => `${handler.reqNode?.is("identifier") ? handler.reqNode.text() : `${resNode.text()}.req`}.get("Referrer") || "/"`;
  for (const response of model.findResponses(handler)) {
    const callee = response.node.field("function")!;
    // Template holes copy the arguments, so rewrites inside them (req.host) land in the copy.
    const RES = callee.field("object")!;
    const [a, b] = response.argNodes;
    const method = response.method;
    // `res.location("back").end()`: the model reads the chain's last call; earlier ones can be `location`.
    for (let call = RES; call.is("call_expression"); call = call.field("function")?.field("object") ?? call) {
      const inner = call.field("function");
      if (!inner?.is("member_expression")) break;
      const [first] = call.field("arguments")?.children().filter((c) => c.isNamed() && !c.is("comment")) ?? [];
      if (["location", "redirect"].includes(inner.field("property")?.text() ?? "") && model.isBack(first)) changes.push(replace(first, back(response.resNode)));
    }
    if (response.legacyForm === "body, status" || response.legacyForm === "status, body") {
      changes.push(replace(response.node, code(`$RES.status($STATUS).${method}($BODY)`, { RES, STATUS: response.statusNode, BODY: response.bodyNode })));
      continue;
    }
    if (response.legacyForm === "status") {
      changes.push(replace(response.node, code("$RES.sendStatus($STATUS)", { RES, STATUS: a })));
      continue;
    }
    // Express 4 took a number literal second as the status unless the first was a number; a first argument that is a number at runtime is rare.
    if (response.legacyForm === "unknown" && b?.is("number") && !a.is("number") && method !== "redirect") {
      changes.push(replace(response.node, code(`$RES.status($STATUS).${method}($BODY)`, { RES, STATUS: b, BODY: a })));
      continue;
    }
    if (response.legacyForm === "unknown") {
      manual.push(`${where(response.node)}: res.${method}() with two arguments whose types aren't known; Express 5 takes res.status(status).${method}(body)`);
      continue;
    }
    if (response.legacyForm === "url, status") {
      changes.push(replace(response.node, code("$RES.redirect($STATUS, $URL)", { RES, STATUS: b, URL: model.isBack(a) ? back(response.resNode) : a })));
      continue;
    }
    if ((method === "redirect" || method === "location") && model.isBack(response.bodyNode)) {
      changes.push(replace(response.bodyNode!, back(response.resNode)));
      continue;
    }
    if (method === "sendfile") {
      changes.push(replace(callee.field("property")!, "sendFile"));
      const options = b?.is("object") ? b : null;
      const hasRoot = options?.children().some((p) => p.is("pair") && p.field("key")?.text().replace(/['"]/g, "") === "root");
      // sendFile needs an absolute path (or a root); sendfile resolved a relative one against the working directory.
      if (a && !hasRoot) changes.push(replace(a, code(`${pathName()}.resolve($PATH)`, { PATH: a })));
    }
  }
  return { changes, manual };
}

function statementOf(node: SgNode): SgNode | null {
  return [node, ...node.ancestors()].find((a) => a.parent()?.is("program") || a.parent()?.is("statement_block")) ?? null;
}

/**
 * Everything the second pass does to one file: the text edits and handler
 * sites the first pass recorded for it, `express.urlencoded()`'s
 * `extended`, the query parser, and a writable `req.query` where handlers
 * write to it. Returns the changes and what is left for a person.
 */
export function migrateFile(root: SgNode, gathered: Gathered, options: Options = {}): { changes: Change[]; manual: string[] } {
  const file = fileOf(root);
  const model = express4({ checkVersion: false });
  const changes: Change[] = [];
  const manual = gathered.manual.filter((m) => m.startsWith(`${file}:`));
  const seen = new Set<string>();

  for (const edit of gathered.edits) {
    if (edit.file !== file || seen.has(`${edit.start}:${edit.end}`)) continue;
    seen.add(`${edit.start}:${edit.end}`);
    const node = nodeAt(root, edit.kind, edit.start, edit.end);
    if (node) changes.push(replace(node, edit.text));
  }

  // One `path` import (or require) for every `sendfile` that needs `path.resolve`.
  let pathModule: string | null = null;
  const pathName = () => {
    if (pathModule === null) {
      const { name, edits } = model.ensureModule(root, "path", "path");
      pathModule = name;
      changes.push(...(edits as Change[]));
    }
    return pathModule;
  };
  const done = new Set<number>();
  for (const site of gathered.handlers) {
    if (site.file !== file || done.has(site.start)) continue;
    done.add(site.start);
    const fn = functionAt(root, site.start);
    if (!fn) continue;
    const result = migrateHandler(model.asHandler(fn, site.kind), pathName);
    changes.push(...result.changes);
    manual.push(...result.manual);
  }

  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const api = model.apiOf(call.field("function"));
    if (api?.name === "urlencoded") {
      const [first] = call.field("arguments")?.children().filter((c) => c.isNamed() && !c.is("comment")) ?? [];
      if (!first) changes.push(replace(call.field("arguments")!, "({ extended: true })"));
      else if (first.is("object")) {
        const hasExtended = first.children().some((p) => (p.is("pair") && p.field("key")?.text().replace(/['"]/g, "") === "extended") || (p.is("shorthand_property_identifier") && p.text() === "extended"));
        if (!hasExtended) changes.push(replace(first, first.children().some((c) => c.isNamed() && !c.is("comment")) ? first.text().replace(/^\{\s*/, "{ extended: true, ") : "{ extended: true }"));
      } else manual.push(`${where(call)}: express.urlencoded() defaults to extended: false in Express 5; pass extended: true in its options to keep nested objects`);
    } else if (api?.name === "query") {
      manual.push(`${where(call)}: express.query() is gone in Express 5; use app.set("query parser", ...)`);
    }
  }
  for (const member of root.findAll({ rule: { kind: "member_expression" } })) {
    if (member.field("property")?.text() === "mime" && model.apiOf(member.field("object"))?.name === "static") {
      manual.push(`${where(member)}: express.static.mime is gone in Express 5; use the mime-types package`);
    }
  }

  const apps = model.findApps(root);
  const sameSite = (sites: { file: string; start: number }[], node: SgNode | null) => !!node && sites.some((s) => s.file === fileOf(node) && s.start === node.range().start.index);
  // The query parser is an app setting; routers mounted on the app parse with it.
  const readsQuery = (app: (typeof apps)[number]) =>
    gathered.readsQueryUntraced || sameSite(gathered.readsQuery, app.node) || model.routeTable(app).some((row) => sameSite(gathered.readsQuery, row.appNode));
  if (options.queryParser !== "simple") {
    for (const app of apps.filter((a) => a.kind === "app" && a.nameNode && readsQuery(a))) {
      const settings = model.findSettings(root).filter((s) => s.appNode?.key() === app.node.key() && s.name === "query parser");
      const statement = statementOf(app.node);
      if (settings.length || !statement) continue;
      const q = quoteOf(root);
      changes.push(insertAfter(statement, `${app.nameNode!.text()}.set(${q}query parser${q}, ${q}extended${q});`));
    }
  }
  const writable = new Set(gathered.writableQuery.filter((w) => w.file === file).map((w) => w.start));
  for (const app of apps.filter((a) => writable.has(a.node.range().start.index))) {
    const statement = statementOf(app.node);
    if (!statement || !app.nameNode) {
      manual.push(`${where(app.node)}: handlers on this ${app.kind} change req.query, which Express 5 parses again on every read; give them a variable of their own`);
      continue;
    }
    const q = quoteOf(root);
    const name = app.nameNode.text();
    changes.push(
      insertAfter(
        statement,
        `// Express 5 parses req.query again on every read; keep Express 4's writable req.query for the handlers that change it.\n${name}.use((req, res, next) => {\n  Object.defineProperty(req, ${q}query${q}, { value: req.query, writable: true, enumerable: true, configurable: true });\n  next();\n});`,
      ),
    );
  }
  return { changes, manual };
}
