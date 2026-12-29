import type { SgNode } from "codemod/ast-grep";
import { callGraph } from "codemod/semantic";
import { findExports, hasDirective, isFunction, localDeclaration, propertyName, stringValue, type ModuleExport } from "./syntax.ts";
import { literalValue, type SegmentConfigKey } from "./read.ts";

/** What a page, layout, boundary or route handler module exports. */
export interface RouteModule {
  file: string;
  client: boolean;
  component: {
    /** A directly visible function, or a binding forwarded from another module. */
    kind: "function" | "reexport" | "none";
    /** Prop names destructured from the first parameter; null when props are taken whole or unknown. */
    props: string[] | null;
    takesProps: boolean;
    /** Uses the implicit arguments object without declaring a prop parameter. */
    undeclaredPropsUse?: boolean;
    propType?: "page-helper" | "unproved-helper" | "required-query";
    reexportFrom: string | null;
    async: boolean;
    /** First async component a boundary renders through JSX, not including its own default export. */
    asyncJsxDescendant?: string;
    /** One runtime import in a boundary's local graph that precludes importing it in the browser. */
    serverOnlyImport?: { file: string; specifier: string; incomplete?: string };
    returnsNothing: boolean;
  };
  metadata: "none" | "value" | "function";
  viewport: "none" | "value" | "function";
  /** Prop names read by the head callbacks; null when a callback can see the whole props object. */
  headProps: string[] | null;
  /** `redirect`/`notFound`/`forbidden`/`unauthorized` imported from next/navigation. */
  guards: boolean;
  /** HTTP methods the module exports, with their declared parameter count (null if unknown). */
  handlers: { method: string; arity: number | null }[];
  /** Non-HTTP handler understood by next-ws, not by Next's HTTP dispatcher. */
  upgrade: boolean;
  hasDefault: boolean;
  generateStaticParams: boolean;
  /** Route segment config exports. Values Next cannot analyze in the route itself have kind "unknown". */
  segmentConfig: Partial<Record<SegmentConfigKey, { kind: "literal"; value: unknown } | { kind: "unknown" }>>;
  /** Exports that could not be traced statically. These may hide more framework exports. */
  unknownExports: { file: string; line: number; why: string }[];
}

const METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
const SEGMENT_CONFIG: readonly SegmentConfigKey[] = ["dynamic", "dynamicParams", "revalidate", "fetchCache", "runtime", "preferredRegion", "maxDuration", "experimental_ppr"];

type Source = { root: SgNode; file: string };
type Binding = Source & { value: SgNode | null; declaration: SgNode; local: string; via?: string };
type Resolve = (from: string, specifier: string) => Source | null;
/**
 * `client` says the importing module is a Client Component module, or is only reached through one: Next.js
 * already bundles what it imports for the browser, under the browser's export conditions.
 */
export type PackageBoundary = (from: string, specifier: string, client?: boolean) => "server-only" | "unverified" | { incomplete: string } | undefined;

/** Ignore TypeScript exports that never become runtime bindings. */
function typeOnly(node: SgNode): boolean {
  return node.children().some(child => !child.isNamed() && child.kind() === "type");
}

const SERVER_MODULES = /^(?:node:|(?:server-only|next\/(?:headers|root-params)|@prisma\/client(?:\/edge)?)(?:\.js)?$|(?:assert|async_hooks|buffer|child_process|cluster|console|crypto|dgram|diagnostics_channel|dns|events|fs|http|http2|https|module|net|os|path|perf_hooks|process|querystring|readline|repl|stream|string_decoder|timers|tls|tty|url|util|v8|vm|worker_threads|zlib)(?:\/|$))/;

/** The browser loads static runtime imports, even when the default component itself is sync. */
function serverOnlyIn(
  source: Source,
  resolve: Resolve,
  packageBoundary: PackageBoundary | undefined,
  flag: (source: Source, node: SgNode, why: string) => void,
): RouteModule["component"]["serverOnlyImport"] {
  // `client`: the module has "use client", or is only reached through one that has. A module reached both ways
  // is read as the server reaches it.
  const queue: (Source & { client?: boolean })[] = [source];
  const seen = new Set<string>();
  for (const current of queue) {
    if (seen.has(current.file)) continue;
    seen.add(current.file);
    const client = current.client === true || hasDirective(current.root, "use client");
    for (const statement of current.root.children()) {
      if (!["import_statement", "export_statement"].includes(String(statement.kind())) || typeOnly(statement))
        continue;
      const clause = statement.children().find(child => child.kind() === "import_clause" || child.kind() === "export_clause");
      const bindings = clause?.children().filter(child => child.isNamed() && child.kind() !== "comment") ?? [];
      const named = bindings.length === 1 && bindings[0]?.kind() === "named_imports"
        ? bindings[0].children().filter(child => child.kind() === "import_specifier") : bindings;
      if (named.length && named.every(typeOnly)) continue;
      const specifier = stringValue(statement.field("source"));
      if (!specifier) continue;
      if (SERVER_MODULES.test(specifier)) return { file: current.file, specifier };
      const target = resolve(current.file, specifier);
      // Server-reached modules first, so a module both sides import is judged as the server's.
      if (target && !seen.has(target.file)) {
        if (client) queue.push({ ...target, client });
        else queue.splice(queue.findLastIndex((entry) => !entry.client) + 1, 0, target);
      }
      if (target) continue;
      const verdict = packageBoundary?.(current.file, specifier, client);
      if (verdict === "server-only") return { file: current.file, specifier };
      if (typeof verdict === "object") return { file: current.file, specifier, incomplete: verdict.incomplete };
      // "Unverified" asks a person to check that the package can run in the browser. For a Client Component
      // module's import Next.js's own build already answered: the package is in its browser bundle.
      if (verdict === "unverified" && !client) flag(current, statement, `unverified package import in a browser boundary: ${specifier} (from ${source.file})`);
    }
  }
  return undefined;
}

function explicitName(entry: ModuleExport): string {
  const spec = entry.node.findAll({ rule: { kind: "export_specifier" } }).find((s) =>
    ((s.field("alias") ?? s.field("name"))?.text() === entry.name));
  return spec?.field("name")?.text() ?? (entry.valueNode?.kind() === "identifier" ? entry.valueNode.text() : entry.name);
}

function guardsOf(root: SgNode): boolean {
  return root.children().some(statement =>
    statement.kind() === "import_statement" && stringValue(statement.field("source")) === "next/navigation" &&
    statement.findAll({ rule: { kind: "import_specifier" } }).some(spec =>
      ["redirect", "notFound", "permanentRedirect", "forbidden", "unauthorized"].includes(spec.field("name")?.text() ?? "")));
}

function functionOf(root: SgNode, value: SgNode | null, seen = new Set<string>()): SgNode | null {
  if (!value) return null;
  if (isFunction(value)) return value;
  if (["parenthesized_expression", "as_expression", "satisfies_expression", "non_null_expression"].includes(String(value.kind()))) {
    return functionOf(root, value.children().find(c => c.isNamed() && c.kind() !== "comment") ?? null, seen);
  }
  if (value.kind() === "identifier" && !seen.has(value.text())) {
    seen.add(value.text());
    return functionOf(root, localDeclaration(root, value.text())?.valueNode ?? null, seen);
  }
  return null;
}

function returnsNothing(fn: SgNode): boolean {
  const body = fn.field("body");
  if (body?.kind() !== "statement_block") return false;
  return !body.findAll({ rule: { kind: "return_statement" } }).some(r =>
    r.ancestors().find(a => isFunction(a) || a.kind() === "method_definition")?.id() === fn.id() &&
    r.children().some(c => c.isNamed() && c.kind() !== "comment"));
}

/** Resolve local exports and relative barrels without executing app code. */
export function readRouteModule(root: SgNode, file: string, resolve: Resolve, boundary = false, packageBoundary?: PackageBoundary): RouteModule {
  const unknownExports: RouteModule["unknownExports"] = [];
  const flag = (source: Source, node: SgNode, why: string) => {
    const line = node.range().start.line + 1;
    if (!unknownExports.some(flag => flag.file === source.file && flag.line === line && flag.why === why)) {
      unknownExports.push({ file: source.file, line, why });
    }
  };
  const walk = (source: Source, active: ReadonlySet<string>): Map<string, Binding> => {
    const seen = new Set(active).add(source.file);
    const explicit = new Map<string, Binding>();
    for (const entry of findExports(source.root)) {
      const named = entry.node.findAll({ rule: { kind: "export_specifier" } }).find(spec =>
        (spec.field("alias") ?? spec.field("name"))?.text() === entry.name);
      if (typeOnly(entry.node) || (named && typeOnly(named)) ||
          ["type_alias_declaration", "interface_declaration"].includes(String(entry.valueNode?.kind()))) continue;
      const local = explicitName(entry);
      let binding: Binding = { ...source, value: entry.valueNode, declaration: entry.node, local };
      if (entry.from) {
        const target = resolve(source.file, entry.from);
        const found = target && !seen.has(target.file) ? walk(target, seen).get(local) : null;
        if (!found) flag(source, entry.node, `cannot resolve ${entry.name} from ${entry.from}`);
        binding = { ...(found ?? binding), via: entry.from };
      }
      explicit.set(entry.name, binding);
    }
    const stars = new Map<string, Binding>();
    const ambiguous = new Set<string>();
    for (const statement of source.root.children()) {
      if (statement.kind() !== "export_statement" || typeOnly(statement) || !statement.children().some(c => c.kind() === "*")) continue;
      const specifier = stringValue(statement.field("source"));
      const target = specifier && resolve(source.file, specifier);
      if (!target) {
        flag(source, statement, `cannot enumerate export * from ${specifier ?? "unknown module"}`);
        continue;
      }
      if (seen.has(target.file)) continue;
      for (const [name, binding] of walk(target, seen)) {
        if (name === "default" || explicit.has(name)) continue;
        const old = stars.get(name);
        if (old && (old.file !== binding.file || old.local !== binding.local)) {
          ambiguous.add(name);
          flag(source, statement, `ambiguous export * binding ${name}`);
        } else stars.set(name, binding);
      }
    }
    for (const [name, binding] of stars) if (!ambiguous.has(name)) explicit.set(name, binding);
    return explicit;
  };

  const exports = walk({ root, file }, new Set());
  const component = exports.get("default");
  const fn = component && functionOf(component.root, component.value);
  const propType = fn && component ? pagePropType(fn, component, resolve) : undefined;
  const metadata = exports.has("generateMetadata") ? "function" : exports.has("metadata") ? "value" : "none";
  const viewport = exports.has("generateViewport") ? "function" : exports.has("viewport") ? "value" : "none";
  const headProps: string[] | null = (() => {
    const names = new Set<string>();
    for (const key of ["generateMetadata", "generateViewport"]) {
      const binding = exports.get(key);
      if (!binding) continue;
      const callback = functionOf(binding.root, binding.value);
      if (!callback) return null;
      if (readsArguments(callback)) return null;
      const reads = propsOf(callback);
      if (!reads.takesProps) continue;
      if (!reads.props) return null;
      for (const name of reads.props) names.add(name);
    }
    return [...names];
  })();
  const handlers = [...exports].flatMap(([method, binding]) => {
    if (!METHODS.includes(method)) return [];
    const handler = functionOf(binding.root, binding.value);
    const params = handler?.field("parameters") ?? handler?.field("parameter");
    const arity = !handler ? null : !params ? 0 : params.kind() === "identifier" ? 1 : params.children().filter(c => c.isNamed() && c.kind() !== "comment").length;
    return [{ method, arity }];
  });
  const segmentConfig: RouteModule["segmentConfig"] = {};
  for (const key of SEGMENT_CONFIG) {
    const binding = exports.get(key);
    if (!binding) continue;
    const decl = binding.declaration.field("declaration");
    const value = !binding.via && binding.file === file && decl?.kind() === "lexical_declaration"
      ? literalValue(binding.value) : undefined;
    segmentConfig[key] = value === undefined ? { kind: "unknown" } : { kind: "literal", value };
  }
  if (component && !fn && !component.via) {
    flag(component, component.declaration, "default export is not a statically visible function");
  }
  let asyncJsxDescendant: string | undefined;
  const serverOnlyImport = boundary ? serverOnlyIn({ root, file }, resolve, packageBoundary, flag) : undefined;
  if (boundary && fn && !/^async\b/.test(fn.text())) {
    try {
      const { callees } = callGraph("tsx");
      const seen = new Set<string>();
      const pending = [fn];
      for (const node of pending) {
        const key = `${node.getRoot().filename()}:${node.range().start.index}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (/^async\b/.test(node.text())) {
          asyncJsxDescendant = node.field("name")?.text() ?? "without a declared name";
          break;
        }
        for (const edge of callees.get(node) ?? []) {
          if (edge.via === "jsx") pending.push(edge.node);
        }
      }
    } catch {
      flag({ root, file }, fn, "could not analyze this boundary's JSX component graph");
    }
  }
  return {
    file,
    client: hasDirective(root, "use client") || Boolean(component && hasDirective(component.root, "use client")),
    guards: guardsOf(root) || Boolean(component && guardsOf(component.root)),
    component: {
      kind: component?.via ? "reexport" : fn ? "function" : "none",
      ...(fn ? propsOf(fn) : { props: null, takesProps: Boolean(component) }),
      ...(fn && !firstParameter(fn) && readsArguments(fn) ? { undeclaredPropsUse: true } : {}),
      ...(propType ? { propType } : {}),
      reexportFrom: component?.via ?? null,
      async: Boolean(fn && /^async\b/.test(fn.text())),
      ...(asyncJsxDescendant ? { asyncJsxDescendant } : {}),
      ...(serverOnlyImport ? { serverOnlyImport } : {}),
      returnsNothing: Boolean(fn && returnsNothing(fn)),
    },
    metadata,
    viewport,
    headProps,
    handlers,
    upgrade: exports.has("UPGRADE"),
    hasDefault: exports.has("default"),
    generateStaticParams: exports.has("generateStaticParams"),
    segmentConfig,
    unknownExports,
  };
}

function pagePropType(fn: SgNode, source: Source, resolve: Resolve) {
  const first = firstParameter(fn);
  const annotation = first?.field("type")?.children().find(c => c.isNamed());
  type Shape = NonNullable<RouteModule["component"]["propType"]> | "no-query" | "optional-query" | "unknown";
  const types = (node: SgNode) => node.children().filter(child => child.isNamed() && child.kind() !== "comment");
  function intersect(shapes: readonly Shape[]): Shape {
    if (shapes.includes("unproved-helper")) return "unproved-helper";
    if (shapes.includes("page-helper"))
      return shapes.every(shape => shape === "page-helper" || shape === "no-query") ? "page-helper" : "unproved-helper";
    if (shapes.includes("required-query")) return "required-query";
    if (shapes.includes("unknown")) return "unknown";
    return shapes.includes("optional-query") ? "optional-query" : "no-query";
  }
  function classifyDeclaration(decl: SgNode, owner: Source, depth: number): Shape {
    if (decl.kind() === "type_alias_declaration") return classify(decl.field("value"), owner, depth + 1);
    if (decl.kind() !== "interface_declaration") return "unknown";
    const bases = types(decl).find(node => node.kind() === "extends_type_clause");
    return intersect([
      classify(decl.field("body"), owner, depth + 1),
      ...(bases ? types(bases).map(base => classify(base, owner, depth + 1)) : []),
    ]);
  }
  function classify(type: SgNode | null | undefined, owner: Source, depth: number): Shape {
    if (!type || depth > 8) return "unknown";
    if (type.kind() === "intersection_type") return intersect(types(type).map(part => classify(part, owner, depth + 1)));
    if (type.kind() === "parenthesized_type") return classify(types(type)[0], owner, depth + 1);
    if (type.kind() === "object_type" || type.kind() === "interface_body") {
      const members = types(type);
      const search = members.find(member => member.kind() === "property_signature" &&
        propertyName(member.field("name")) === "searchParams");
      if (search) return search.children().some(child => child.kind() === "?") ? "optional-query" : "required-query";
      return members.every(member => member.kind() === "property_signature" &&
        propertyName(member.field("name")) !== null) ? "no-query" : "unknown";
    }
    const name = type.kind() === "generic_type" ? type.field("name")?.text() : type.kind() === "type_identifier" ? type.text() : null;
    if (!name) return "unknown";
    for (const statement of owner.root.children()) {
      const local = statement.kind() === "export_statement" ? statement.field("declaration") : statement;
      if (local && local.field("name")?.text() === name &&
        ["type_alias_declaration", "interface_declaration", "class_declaration", "enum_declaration"].includes(String(local.kind())))
        return classifyDeclaration(local, owner, depth);
      if (statement.kind() !== "import_statement") continue;
      for (const spec of statement.findAll({ rule: { kind: "import_specifier" } })) {
        if ((spec.field("alias") ?? spec.field("name"))?.text() !== name) continue;
        const target = resolve(owner.file, stringValue(statement.field("source")) ?? "");
        const imported = spec.field("name")?.text();
        if (target && imported) {
          for (const item of target.root.children()) {
            const decl = item.kind() === "export_statement" ? item.field("declaration") : null;
            if (decl?.field("name")?.text() === imported && decl)
              return classifyDeclaration(decl, target, depth);
          }
        }
        return "unknown";
      }
    }
    return name === "PageProps" && type.kind() === "generic_type" ? "page-helper" : "unknown";
  }
  const shape = classify(annotation, source, 0);
  return shape === "page-helper" || shape === "unproved-helper" || shape === "required-query" ? shape : undefined;
}

function firstParameter(fn: SgNode) {
  const params = fn.field("parameters") ?? fn.field("parameter");
  return params?.kind() === "identifier" ? params : params?.children().find(c => c.isNamed() && c.kind() !== "comment");
}

function readsArguments(fn: SgNode) {
  return fn.kind() !== "arrow_function" &&
    Boolean(fn.field("body")?.find({ rule: { kind: "identifier", regex: "^arguments$" } }));
}

function propsOf(fn: SgNode): { props: string[] | null; takesProps: boolean } {
  const first = firstParameter(fn);
  if (!first) return { props: null, takesProps: false };
  if (readsArguments(fn)) return { props: null, takesProps: true };
  const pattern = first.field("pattern") ?? first;
  if (pattern.kind() === "object_pattern") {
    const names: string[] = [];
    for (const child of pattern.children()) {
      if (child.kind() === "shorthand_property_identifier_pattern") names.push(child.text());
      else if (child.kind() === "pair_pattern") {
        const key = propertyName(child.field("key"));
        if (key === null) return { props: null, takesProps: true };
        names.push(key);
      }
      else if (child.kind() === "object_assignment_pattern") names.push(child.field("left")!.text());
      else if (child.kind() === "rest_pattern") return { props: null, takesProps: true };
    }
    return { props: names, takesProps: true };
  }
  return { props: null, takesProps: true };
}
