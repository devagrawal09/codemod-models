import { parse, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";
import type { AppRouterFile } from "@codemod-models/next-16";
import type { NextInventory } from "./inspect.ts";
import type { FromStep } from "./shared.ts";

type Document = { source: string; html: string; body: string };
type DocumentPage = { source: string; path: string; segments: (string | null)[]; document: number };
export type MultipleDocuments = { documents: Document[]; pages: DocumentPage[] };
const dir = (path: string) => path.slice(0, path.lastIndexOf("/"));
const named = (node: SgNode | null | undefined) => node?.children().filter((child) => child.isNamed() && child.kind() !== "comment") ?? [];
const unparen = (node: SgNode | undefined): SgNode | undefined => node?.kind() === "parenthesized_expression" ? unparen(named(node)[0]) : node;
const parseFile = (path: string) => parse({ path, text: files.read(path), language: "tsx" }).root();

function elements(node: SgNode): SgNode[] {
  return named(node).filter(child => !["jsx_opening_element", "jsx_closing_element"].includes(child.kind()) &&
    !(child.kind() === "jsx_text" && /^\s*[\r\n]\s*$/.test(child.text())));
}

function literalAttributes(node: SgNode, tag: string): string | null {
  const opening = node.field("open_tag");
  if (node.kind() !== "jsx_element" || opening?.field("name")?.text() !== tag) return null;
  const attrs = named(opening).slice(1);
  const keys = new Set<string>();
  for (const attr of attrs) {
    const [key, value, extra] = named(attr);
    if (attr.kind() !== "jsx_attribute" || !key || value?.kind() !== "string" || extra ||
      !/^(?:lang|dir|className|id|(?:data|aria)-[a-z0-9-]+)$/.test(key.text()) || keys.has(key.text())) return null;
    keys.add(key.text());
  }
  return attrs.map(attr => ` ${attr.text()}`).join("");
}

/** Only lift an unconditional, literal HTML shell in the actual default function's return. */
function shell(path: string): Document | null {
  const root = parseFile(path);
  const exports = named(root).filter(node => node.kind() === "export_statement" && /^export\s+default\b/.test(node.text()));
  const fn = exports.length === 1 ? exports[0]?.field("declaration") : null;
  if (fn?.kind() !== "function_declaration" || /^async\b/.test(fn.text())) return null;
  const args = named(fn.field("parameters"));
  const pattern = args.length === 1 && args[0]?.field("pattern");
  if (!pattern || pattern.kind() !== "object_pattern" || !/^\{\s*children\s*\}$/.test(pattern.text())) return null;
  const statements = named(fn.field("body"));
  const outer = statements.length === 1 && statements[0]?.kind() === "return_statement" ? unparen(named(statements[0])[0]) : undefined;
  if (!outer) return null;
  const html = literalAttributes(outer, "html");
  const children = elements(outer);
  const inner = children.length === 1 ? children[0] : undefined;
  const body = inner ? literalAttributes(inner, "body") : null;
  if (html === null || body === null || !inner) return null;
  const descendants = outer.findAll({ rule: { kind: "jsx_opening_element" } });
  if (descendants.filter(node => /^(html|body|head)$/.test(node.field("name")?.text() ?? "")).length !== 2) return null;
  return { source: path, html, body };
}

function supportedLink(statement: SgNode, root: SgNode): boolean {
  const clause = named(statement).find(node => node.kind() === "import_clause");
  const bindings = named(clause);
  if (bindings.length !== 1 || bindings[0]?.kind() !== "identifier") return false;
  const name = bindings[0].text();
  const tags = root.findAll({ rule: { any: [{ kind: "jsx_opening_element" }, { kind: "jsx_self_closing_element" }, { kind: "jsx_closing_element" }] } })
    .filter(node => node.field("name")?.text() === name);
  const matchingName = root.findAll({ rule: { kind: "identifier" } }).filter(node => node.text() === name);
  if (matchingName.length !== tags.length + 1) return false; // no alias, forwarding, or shadowing
  return tags.every(tag => {
    if (tag.kind() === "jsx_closing_element") return true;
    let href = false;
    for (const attr of named(tag).slice(1)) {
      const [key, value] = named(attr);
      if (attr.kind() !== "jsx_attribute" || !key) return false;
      if (key.text() === "href") {
        if (href || value?.kind() !== "string") return false;
        const target = value.text().slice(1, -1);
        if (!/^\/(?:[A-Za-z\d-]+\/)*[A-Za-z\d-]*(?:[?#][A-Za-z\d/?&=+.%#~_-]*)?$/.test(target) ||
          /&(?:[a-z]+|#\d+);/i.test(target)) return false;
        href = true;
      } else if (!["id", "className", "title", "prefetch"].includes(key.text())) return false;
    }
    return href;
  });
}

/** A first safe slice: no shared root, no request/asset-policy migration and only proved Link uses. */
export function multipleDocuments(inventory: FromStep<NextInventory>, config: string | null): MultipleDocuments | undefined {
  if (inventory.documentLayouts.length <= 1) return;
  const layouts = [...inventory.documentLayouts].sort();
  const fail = (why: string): never => { throw new Error(`Cannot migrate multiple root layouts (${layouts.join(", ")}): ${why}. Nothing was written.`); };
  const routeFiles = inventory.routeFiles as AppRouterFile[];
  const roots = routeFiles.filter(route => route.kind === "layout" && layouts.includes(route.file));
  if (roots.length !== layouts.length) fail("a document layout was not inventoried");
  if (config || inventory.proxyFile || inventory.proxyFlag || inventory.instrumentationFile || inventory.instrumentationFlag || inventory.pagesApiRoutes.length)
    fail("request policy, Next config, instrumentation, and Pages API cannot be proven for every document");
  // A single static app-root manifest is shared, byte-for-byte, by all
  // documents. A module may depend on the request or choose a different URL.
  const asset = inventory.metadataFiles[0];
  if (asset?.name === "manifest" && (!asset.static || asset.unsupported || inventory.metadataFiles.length !== 1))
    fail(`${asset.file}: a single shared static web manifest cannot be proven for every document`);
  if ((asset && asset.name !== "manifest") || inventory.imageFiles.length || inventory.fonts.calls.length)
    fail("document-scoped assets cannot be proven");
  if (routeFiles.some(route => !["layout", "page"].includes(route.kind) || route.slot !== null ||
    route.segments.some(segment => !["group", "static", "dynamic"].includes(segment.kind) ||
      (segment.kind === "static" && !/^[A-Za-z\d-]+$/.test(segment.name)))))
    fail("only ordinary layouts and pages with simple static/dynamic URL segments are supported");
  if (routeFiles.some(route => route.kind === "layout" && route.segments.length === 0))
    fail("an enclosing app layout changes the document ownership");
  if (roots.some(a => roots.some(b => a !== b && dir(a.file).startsWith(`${dir(b.file)}/`))))
    fail("document roots overlap");
  const ownerOf = (file: string) => roots.findIndex(root => file.startsWith(`${dir(root.file)}/`));
  for (const route of routeFiles) {
    const owner = ownerOf(route.file);
    if (owner < 0) fail(`${route.file} does not have a proven document`);
    if (route.kind === "layout" && route.file !== roots[owner]?.file) fail(`${route.file} is a nested layout`);
  }
  const documents = roots.map(root => shell(root.file) ?? fail(`${root.file} is not an unconditional literal <html>/<body> default layout`));
  const pages = routeFiles.filter(route => route.kind === "page").map(route => ({
    source: route.file, path: route.path, document: ownerOf(route.file),
    segments: route.segments.filter(segment => segment.kind !== "group").map(segment => segment.kind === "dynamic" ? null : segment.name),
  }));
  if (asset && pages.some(page => page.segments.length === 1 && page.segments[0] === null))
    fail(`${asset.file}: a dynamic document path overlaps the manifest`);
  if (documents.some((_, index) => !pages.some(page => page.document === index))) fail("a document has no page");
  for (const [i, page] of pages.entries()) {
    if (pages.slice(i + 1).some(other => (other.document !== page.document ||
      other.segments.every((value, at) => (value === null) === (page.segments[at] === null))) &&
      other.segments.length === page.segments.length &&
      other.segments.every((value, at) => value === null || page.segments[at] === null || value === page.segments[at])))
      fail(`${page.source} overlaps another page's URL ownership`);
  }
  const sources = new Set(inventory.sources);
  for (const file of sources) {
    const root = parseFile(file);
    const facts = inventory.routeModules[file];
    if (facts && (facts.guards || facts.component.serverOnlyImport || facts.generateStaticParams ||
        facts.unknownExports?.length || Object.keys(facts.segmentConfig ?? {}).length ||
        facts.metadata === "function" || facts.viewport === "function" || facts.component.kind === "reexport"))
      fail(`${file} has a route export or guard that cannot be proven for multiple documents`);
    for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
      const source = statement.field("source")?.text().slice(1, -1);
      if (statement.text().startsWith("import type ") || source === "react" || source === "react/jsx-runtime") continue;
      if (source === "next/link" && supportedLink(statement, root)) continue;
      if (source?.startsWith(".") && /^(?!.*\.(?:css|scss|sass|less)(?:$|\?))[.\w/-]+$/.test(source)) {
        const parts = dir(file).split("/");
        for (const piece of source.split("/")) {
          if (piece === "..") parts.pop();
          else if (piece !== ".") parts.push(piece);
        }
        const base = parts.join("/");
        const candidates = /\.[jt]sx?$/.test(base) ? [base] : [".ts", ".tsx", ".js", ".jsx", "/index.ts", "/index.tsx", "/index.js", "/index.jsx"].map(ext => base + ext);
        if (candidates.filter(candidate => sources.has(candidate)).length === 1) continue;
      }
      fail(`${file} imports ${source ?? "an unknown module"} without a document-safe proof`);
    }
    if (root.find({ rule: { kind: "call_expression", has: { field: "function", regex: "^(import|require)$" } } }) ||
      root.find({ rule: { kind: "export_statement", has: { field: "source", regex: "." } } }) ||
      root.find({ rule: { kind: "string", regex: "^[\\\"']use server[\\\"']$" } }))
      fail(`${file} has unproved dynamic dependencies, re-exports, or server actions`);
    if (root.find({ rule: { any: [{ kind: "jsx_opening_element" }, { kind: "jsx_self_closing_element" }], has: { field: "name", regex: "^(style|script|link|meta|head|title)$" } } }))
      fail(`${file} has document resources that need an isolation proof`);
  }
  return { documents, pages };
}

export function documentOwnershipSource(proof: FromStep<MultipleDocuments>, routes: readonly { kind: string; source: string; id: string }[]): string {
  const byRoute: Record<string, number> = Object.create(null);
  const ownershipFailure = (why: string): never => {
    throw new Error(`Cannot migrate multiple root layouts: ${why}. Nothing was written.`);
  };
  const layoutIds = proof.documents.map(document => {
    const planned = routes.filter(route => route.kind === "layout" && route.source === document.source);
    if (planned.length !== 1) ownershipFailure(`${document.source} was not planned exactly once`);
    return planned[0]!.id;
  });
  if (new Set(layoutIds).size !== layoutIds.length) ownershipFailure("planned document layouts share a route ID");
  for (const page of proof.pages) {
    const matching = routes.filter(route => route.kind === "page" && route.source === page.source);
    if (matching.length !== 1) ownershipFailure(`${page.source} was not planned exactly once`);
    const id = matching[0]!.id;
    if (id in byRoute || !id.startsWith(`${layoutIds[page.document]}/`))
      ownershipFailure(`${page.source} does not have a unique planned route under its document`);
    byRoute[id] = page.document;
  }
  const rows = proof.pages.map(page => [page.segments, page.document]);
  return `const routes: Record<string, number> = ${JSON.stringify(byRoute)};
const paths: [readonly (string | null)[], number][] = ${JSON.stringify(rows)};
export function documentForMatch(routeId: string): number | undefined {
  return Object.prototype.hasOwnProperty.call(routes, routeId) ? routes[routeId] : undefined;
}
export function documentForPath(pathname: string): number | undefined {
  const raw = pathname.replace(/\\/$/, "").slice(1);
  const parts = raw ? raw.split("/") : [];
  if (parts.some(part => !part)) return undefined;
  return paths.find(([segments]) => segments.length === parts.length &&
    segments.every((segment, index) => segment === null || segment === parts[index]))?.[1];
}
`;
}
