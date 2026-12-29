import { finalRuleHint } from "@codemod-models/eslint-9";
import { propertyName, stringValue, type AppRouterApp } from "@codemod-models/next-16";
import { insertBefore } from "codemod/ast-edit";
import { parse, type Edit, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";
import { fromApp, inApp, utf8Length } from "./shared.ts";

export interface RouteImportStyle {
  descending: boolean;
  ranks: ReadonlyMap<string, number>;
  separate: boolean;
  typesLast: boolean;
  spacing?: "always" | "never" | "ignore";
  alphabetize?: "asc" | "desc" | "ignore";
  caseInsensitive?: boolean;
  internalPatterns?: readonly string[];
  resolve?: (specifier: string) => string | undefined;
}

const items = (node?: SgNode) => node?.children().filter(c => c.isNamed() && c.kind() !== "comment") ?? [];
function array(node?: SgNode | null): SgNode[] | undefined {
  if (node?.kind() !== "array") return;
  let expectItem = true;
  for (const child of node.children()) {
    if (child.kind() === ",") {
      if (expectItem) return;
      expectItem = true;
    } else if (child.isNamed() && child.kind() !== "comment") {
      if (!expectItem) return;
      expectItem = false;
    }
  }
  return items(node);
}

function options(node?: SgNode) {
  if (node?.kind() !== "object") return null;
  const result = new Map<string, SgNode>();
  for (const pair of items(node)) {
    const key = propertyName(pair.field("key"));
    if (pair.kind() !== "pair" || pair.field("key")?.kind() === "computed_property_name" ||
        key === null || result.has(key) || key === "__proto__") return null;
    const value = pair.field("value");
    if (!value) return null;
    result.set(key, value);
  }
  return result;
}

const kinds = ["builtin", "external", "internal", "parent", "sibling", "index", "object", "type", "unknown"];

// Only literal rule options. Nothing in the app's config is loaded or executed.
function style(rule: SgNode | null): RouteImportStyle | undefined {
  const [level, value, extra] = array(rule) ?? [];
  if (!level || extra || !["warn", "error", "1", "2"].includes(stringValue(level) ?? level.text())) return;
  const settings = options(value);
  if (!settings || [...settings.keys()].some(key =>
    !["groups", "alphabetize", "newlines-between", "pathGroups"].includes(key))) return;
  const alphabetize = options(settings.get("alphabetize"));
  if (settings.has("alphabetize") && (!alphabetize || [...alphabetize.keys()].some(key => key !== "order" && key !== "caseInsensitive"))) return;
  const order = alphabetize?.has("order") ? stringValue(alphabetize.get("order")) : "ignore";
  if (order !== "asc" && order !== "desc" && order !== "ignore") return;
  const insensitive = alphabetize?.get("caseInsensitive");
  if (insensitive && insensitive.kind() !== "true" && insensitive.kind() !== "false") return;
  const spacing = settings.has("newlines-between") ? stringValue(settings.get("newlines-between")) : "ignore";
  if (spacing !== "always" && spacing !== "never" && spacing !== "ignore") return;
  // The rule's defaults exclude builtin, external and object from
  // pathGroups. Accept only unpositioned, literal internal prefixes.
  const paths = settings.get("pathGroups");
  const pathGroups = array(paths);
  if (paths && (!pathGroups || pathGroups.some(path => {
    const group = options(path);
    return !group || group.size !== 2 || stringValue(group.get("group")) !== "internal" ||
      !/^[\w-]+(?:\/\*\*)?$/.test(stringValue(group.get("pattern")) ?? "");
  }))) return;
  const groups = array(settings.get("groups"));
  if (!groups) return;
  const ranks = new Map<string, number>();
  for (const [rank, group] of groups.entries()) {
    const members = group.kind() === "array" ? array(group) : [group];
    if (!members?.length) return;
    for (const member of members) {
      const name = stringValue(member);
      if (!name || !kinds.includes(name) || ranks.has(name)) return;
      ranks.set(name, rank);
    }
  }
  const typesLast = ranks.has("type");
  // The plugin puts omitted, recognized groups together after the explicit list.
  for (const kind of kinds) if (!ranks.has(kind)) ranks.set(kind, groups.length);
  return { ranks, descending: order === "desc", separate: spacing === "always", typesLast,
    spacing, alphabetize: order, caseInsensitive: insensitive?.kind() === "true",
    internalPatterns: pathGroups?.map(path => stringValue(options(path)?.get("pattern"))!) };
}

export function routeImportStyle(app: AppRouterApp): (file: string) => RouteImportStyle | undefined {
  try {
    return readStyle(app);
  } catch {
    // A directory or unreadable config is not evidence of a style policy.
    return () => undefined;
  }
}

function importOrderHint(app: AppRouterApp): ReturnType<typeof finalRuleHint> {
  const configs = ["js", "mjs", "cjs", "ts", "mts", "cts"]
    .map(ext => inApp(app, `eslint.config.${ext}`)).filter(path => files.exists(path));
  if (configs.length !== 1) return null;
  const path = configs[0]!;
  const text = files.read(path);
  if (!text.includes("import/order") || text.includes("simple-import-sort")) return null;
  const root = parse({ path, text }, { language: /\.[cm]?ts$/.test(path) ? "typescript" : "javascript" }).root();
  return finalRuleHint(root, "import/order");
}

function readStyle(app: AppRouterApp): (file: string) => RouteImportStyle | undefined {
  const hint = importOrderHint(app);
  const placement = style(hint?.value ?? null);
  if (!hint || !placement) return () => undefined;
  const layer = hint.value.parent()?.parent()?.parent()?.parent();
  const layerOptions = options(layer ?? undefined);
  if (!layerOptions) return () => undefined;
  // ESLint merges settings from earlier layers. Don't guess when an earlier
  // literal layer supplies settings that could change import grouping.
  if (items(layer?.parent() ?? undefined).slice(0, -1).some(earlier =>
    options(earlier)?.has("settings"))) return () => undefined;
  const resolver = resolverOptions(layerOptions.get("settings"));
  if (!resolver) return () => undefined;
  placement.resolve = importResolution(app, resolver);
  return file => (app.dir === "." || app.dir === "" || file.startsWith(`${app.dir}/`)) &&
    hint.appliesTo(fromApp(app, file)) ? placement : undefined;
}

type Resolver = { paths: string[]; extensions: string[] };
function resolverOptions(node?: SgNode): Resolver | undefined {
  const fallback = { paths: [], extensions: [".js", ".json", ".node"] };
  if (!node) return fallback;
  const settings = options(node);
  if (!settings || [...settings.keys()].some(key => key.startsWith("import/") &&
      !["import/resolver", "import/extensions", "import/parsers"].includes(key))) return;
  if (!settings.has("import/resolver")) return fallback;
  const resolver = options(settings.get("import/resolver"));
  if (resolver?.size !== 1) return;
  const nodeOptions = options(resolver.get("node"));
  if (!nodeOptions || [...nodeOptions.keys()].some(key => key !== "paths" && key !== "extensions")) return;
  const values = (key: "paths" | "extensions", valid: RegExp) => {
    if (!nodeOptions.has(key)) return fallback[key];
    const parts = array(nodeOptions.get(key))?.map(stringValue);
    return parts?.every((part): part is string => part !== null && valid.test(part)) ? parts : undefined;
  };
  const paths = values("paths", /^(?:[\w-]+\/)*[\w-]+$/);
  const extensions = values("extensions", /^\.[a-z]+$/);
  return paths && extensions ? { paths, extensions } : undefined;
}

const packageName = /^(@[\w.-]+\/[\w.-]+|[\w][\w.-]*)(?:\/[\w./-]+)?$/;
const relativeKind = (path: string) => path === ".." || path.startsWith("../") ? "parent" :
  [".", "./", "./index", "./index.js"].includes(path) ? "index" : path.startsWith("./") ? "sibling" : undefined;
// Stock Node names accepted by the import plugin's default resolver. Unknown
// protocols are not packages. Builtins don't confer movement permission.
const builtin = new Set("assert async_hooks buffer child_process cluster console constants crypto dgram diagnostics_channel dns domain events fs http http2 https module net os path perf_hooks process punycode querystring readline repl stream string_decoder sys timers tls trace_events tty url util v8 vm wasi worker_threads zlib".split(" "));
const builtinKind = (path: string) => path.startsWith("node:") || builtin.has(path.split("/")[0]!) ? "builtin" : undefined;
const bareName = (path: string) => packageName.exec(path)?.[1];
const stylePath = /[.](?:[cm]?css|less|scss|sass|styl|stylus)(?:$|\/)/i;
const internalPattern = (path: string, pattern: string) => pattern.endsWith("/**")
  ? path.startsWith(pattern.slice(0, -2)) && !path.split("/").some(part => part.startsWith("."))
  : path === pattern;

/** Classify only the literal Node lint resolver's groups; this is not proof about what Vite loads. */
function importResolution(app: AppRouterApp, resolver: Resolver): NonNullable<RouteImportStyle["resolve"]> {
  const cache = new Map<string, string | undefined>();
  return path => {
    if (!cache.has(path)) {
      let kind: string | undefined;
      if (bareName(path) && !path.split("/").some(part => !part || part === "." || part === "..")) {
        try {
          const suffixes = ["", "/package.json", ...resolver.extensions, ...resolver.extensions.map(ext => `/index${ext}`)];
          kind = resolver.paths.some(dir =>
            suffixes.some(suffix => files.exists(inApp(app, `${dir}/${path}${suffix}`)))) ? "internal" : "external";
        } catch { /* Leave an unreadable group unchanged. */ }
      }
      cache.set(path, kind);
    }
    return cache.get(path);
  };
}

interface OwnedImports {
  /** Edited text's 0-based UTF-8 byte positions of the import keywords. Omit for generated text only. */
  owned?: ReadonlySet<number>;
}
interface Edge {
  text: string;
  path: string;
  group: number;
  owned: boolean;
  type: boolean;
  pinned: boolean;
  start: number;
  end: number;
  startPos: number;
  endPos: number;
}

function compare(left: Edge, right: Edge, policy: RouteImportStyle): number {
  if (left.group !== right.group) return left.group - right.group;
  if (policy.alphabetize === "ignore") return 0;
  const segments = (path: string) => (policy.caseInsensitive ? path.toLowerCase() : path).split("/");
  const a = segments(left.path), b = segments(right.path);
  const relative = (part: string | undefined) => part === "." || part === "..";
  const dir = (policy.alphabetize ? policy.alphabetize === "desc" : policy.descending) ? -1 : 1;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (i === 0 && relative(a[0]) && relative(b[0])) {
      if (a[0] !== b[0]) break;
    } else if (a[i] !== b[i]) return (a[i]! < b[i]! ? -1 : 1) * dir;
  }
  return (a.length - b.length) * dir;
}

function canSwap(left: Edge, right: Edge): boolean {
  if (left.pinned || right.pinned) return false;
  return (left.type && left.owned) || (right.type && right.owned);
}

function orderEdits(text: string, root: SgNode, policy: RouteImportStyle, opts: OwnedImports): Edit[] {
  const changes: Edit[] = [];
  const ownedByWriter = (start: number) => opts.owned?.has(start) ?? true;
  const nodes = root.children();
  let segment: Edge[] = [];
  let index = 0, bytes = 0;
  const charOffset = (offset: number) => {
    while (bytes < offset && index < text.length) {
      const char = String.fromCodePoint(text.codePointAt(index)!);
      index += char.length;
      bytes += utf8Length(char);
    }
    return index;
  };
  const whitespace = (left: Edge, right: Edge) => text.slice(left.end, right.start);
  const spacing = policy.spacing ?? (policy.separate ? "always" : "ignore");
  const finish = () => {
    if (segment.length < 2) { segment = []; return; }
    const edges = [...segment];
    // Only an owned explicit type can change position.
    for (let i = 1; i < edges.length; i++) for (let j = i; j > 0; j--) {
      const left = edges[j - 1]!, right = edges[j]!;
      if (!canSwap(left, right) || compare(left, right, policy) <= 0) break;
      edges[j - 1] = right;
      edges[j] = left;
    }
    for (const [i, original] of segment.entries()) {
      const now = edges[i]!;
      if (original !== now) changes.push({ startPos: original.startPos, endPos: original.endPos, insertedText: now.text });
      const next = edges[i + 1], originalNext = segment[i + 1];
      if (spacing === "ignore" || !next || !originalNext ||
          !(now.owned || next.owned || original !== now || originalNext !== next)) continue;
      const gap = whitespace(original, originalNext);
      const newline = /\r?\n/.exec(gap)![0];
      const needed = spacing === "always" && now.group !== next.group ? 2 : 1;
      const lines = gap.match(/\n/g)!.length;
      if (needed === 2 ? lines < 2 : lines > 1)
        changes.push({ startPos: original.endPos, endPos: originalNext.startPos,
          insertedText: /^[\t ]*/.exec(gap)![0] + newline.repeat(needed) + /[\t ]*$/.exec(gap)![0] });
    }
    segment = [];
  };
  for (const [i, node] of nodes.entries()) {
    const source = node.kind() === "import_statement" && node.children().some(c => c.kind() === "import_clause") ? node.field("source") : null;
    const { start, end } = node.range();
    const path = stringValue(source);
    if (!path || /[?!#\\\0]/.test(path) || stylePath.test(path) ||
        node.find({ rule: { any: [{ kind: "comment" }, { kind: "import_attribute" }] } })) { finish(); continue; }
    const type = node.children().some(c => c.kind() === "type");
    const detected = type && policy.typesLast ? "type"
      : relativeKind(path) ?? builtinKind(path) ?? policy.resolve?.(path);
    const kind = detected && !["builtin", "external", "object"].includes(detected) &&
      policy.internalPatterns?.some(pattern => internalPattern(path, pattern)) ? "internal" : detected;
    const group = kind && policy.ranks.get(kind);
    if (typeof group !== "number") { finish(); continue; }
    const owned = ownedByWriter(start.index);
    const edge: Edge = {
      text: node.text(), path, group, owned, type,
      pinned: nodes[i - 1]?.kind() === "comment" ||
        (nodes[i + 1]?.kind() === "comment" && nodes[i + 1]?.range().start.line === end.line),
      start: charOffset(start.index), end: charOffset(end.index), startPos: start.index, endPos: end.index,
    };
    const last = segment.at(-1);
    if (last && !/^[\t ]*(?:\r?\n[\t ]*)+$/.test(whitespace(last, edge))) finish();
    segment.push(edge);
  }
  finish();
  return changes;
}

/** Writer-local placement only; unknown syntax/config and unrelated bytes are left alone. */
export function placeOwnedImports(file: string, text: string, policy: RouteImportStyle | undefined, opts: OwnedImports = {}): string {
  const extension = /\.[cm]?([jt]sx?)$/.exec(file)?.[1];
  const language = extension === "ts" ? "typescript" : extension?.startsWith("j") ? "javascript" : extension;
  if (!policy || opts.owned?.size === 0 || !language || !text.includes("import") || /\.d\.[cm]?ts$/.test(file)) return text;
  const root = parse({ path: file, text }, { language }).root();
  if (root.find({ rule: { kind: "ERROR" } })) return text;
  const edits = orderEdits(text, root, policy, opts);
  if (!edits.length) return text;
  const placed = root.commitEdits(edits);
  const next = parse({ path: file, text: placed }, { language }).root();
  // The only statements allowed to change position are erased
  // `import type` declarations. This also protects bare/inline type imports,
  // re-exports, directives, requires and all other top-level code without
  // having to prove what any runtime import resolves to.
  return !next.find({ rule: { kind: "ERROR" } }) && runtimeStatementSequence(root) === runtimeStatementSequence(next)
    ? placed : text;
}

function runtimeStatementSequence(root: SgNode): string {
  return JSON.stringify(root.children().filter(node => node.isNamed() &&
    !(node.kind() === "import_statement" && node.children().some(child => child.kind() === "type")))
    .map(node => [node.kind(), node.text()]));
}

/** Pre-spacing import order, independent of the new writer policy. Keeping
 * this decision byte-compatible prevents new library evaluation orders. */
function legacyStyle(rule: SgNode | null): RouteImportStyle | undefined {
  if (rule?.kind() !== "array") return;
  const [level, value, extra] = items(rule);
  if (!level || extra || !["warn", "error", "1", "2"].includes(stringValue(level) ?? level.text())) return;
  const legacyOptions = (node?: SgNode) => {
    const value = options(node);
    return value && !value.has("") ? value : null;
  };
  const settings = legacyOptions(value);
  if (!settings || [...settings.keys()].some(key =>
    !["groups", "alphabetize", "newlines-between", "pathGroups"].includes(key))) return;
  const order = stringValue(legacyOptions(settings.get("alphabetize"))?.get("order"));
  if (order !== "asc" && order !== "desc") return;
  const spacing = stringValue(settings.get("newlines-between"));
  if (settings.has("newlines-between") && spacing !== "always" && spacing !== "never") return;
  const paths = settings.get("pathGroups");
  if (paths && (paths.kind() !== "array" || items(paths).some(path => {
    const group = legacyOptions(path);
    return !group || group.size !== 2 || stringValue(group.get("group")) !== "internal" ||
      !/^(?!react(?:\/|$))[\w-]+(?:\/\*\*)?$/.test(stringValue(group.get("pattern")) ?? "");
  }))) return;
  const groups = settings.get("groups");
  if (groups?.kind() !== "array") return;
  const ranks = new Map<string, number>();
  for (const [rank, group] of items(groups).entries()) {
    for (const member of group.kind() === "array" ? items(group) : [group]) {
      const name = stringValue(member);
      if (!name || ranks.has(name)) return;
      ranks.set(name, rank);
    }
  }
  const external = ranks.get("external"), parent = ranks.get("parent"), type = ranks.get("type");
  if (external === undefined || parent === undefined || external >= parent ||
      parent !== ranks.get("sibling") || (type !== undefined && type <= parent)) return;
  return { ranks, descending: order === "desc", separate: spacing === "always", typesLast: type !== undefined };
}

export function legacyRouteImportStyle(app: AppRouterApp): (file: string) => RouteImportStyle | undefined {
  try {
    const hint = importOrderHint(app);
    const style = legacyStyle(hint?.value ?? null);
    return file => style && hint?.appliesTo(fromApp(app, file)) ? style : undefined;
  } catch {
    return () => undefined;
  }
}

/** Keep the already-shipped insert-only formatting in startup writers. */
export function startupImportSpacing(file: string, text: string, style?: RouteImportStyle): string {
  if (!style?.separate || !text.includes("import ")) return text;
  const root = parse({ path: file, text, language: "typescript" }).root();
  const edits: Edit[] = [];
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  let prior: { line: number; group: number } | undefined;
  for (const node of root.children()) {
    const left = prior;
    prior = undefined;
    if (node.kind() !== "import_statement" || !node.children().some(child => child.kind() === "import_clause")) continue;
    const path = stringValue(node.field("source"));
    if (!path || /\.(?:css|less|scss|sass|styl)(?:[?#]|$)/.test(path)) continue;
    const { start, end } = node.range();
    const kind = style.typesLast && node.children().some(child => child.kind() === "type") ? "type"
      : /^\.\.?\//.test(path) ? "parent" : path.startsWith("node:") ? "builtin" : "external";
    const group = style.ranks.get(kind);
    if (group === undefined) continue;
    prior = { line: end.line, group };
    if (!left || left.line + 1 !== start.line || left.group === group) continue;
    const separator = insertBefore(node, "");
    separator.insertedText = newline;
    edits.push(separator);
  }
  return edits.length ? root.commitEdits(edits) : text;
}
