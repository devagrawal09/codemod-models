// Axum 0.7 → 0.8, file by file. Reads go through the 0.7 model; what 0.8
// accepts (its path syntax, which extractors `Option<X>` still works for)
// comes from the 0.8 model.
import type { Edit, SgNode } from "codemod/ast-grep";
import { ensureImport, insertAfter, remove } from "codemod/ast-edit";
import { axum as axum07, parsePath, rustString, type Extractor, type Nest, type Route } from "@codemod-models/axum-0.7";
import { EXTRACTORS as EXTRACTORS_08, formatPath } from "@codemod-models/axum-0.8";

export type Change = Edit;

/** Something the migration leaves to a person: `problem` blocks a rewrite, `warning` is a change in behavior to check. */
export interface Finding {
  kind: "problem" | "warning";
  node: SgNode;
  message: string;
}

export interface MigrateOptions {
  /**
   * Rewrite every `Option<X>` extractor to `Result<X, Rejection>` + `.ok()`,
   * keeping 0.7's meaning (None on any rejection). By default only extractors
   * 0.8 has no `Option` support for are rewritten; the others keep `Option`,
   * which in 0.8 means "None when absent, an error when invalid".
   */
  exactOptional?: boolean;
}

const v7 = () => axum07();

function where(node: SgNode): string {
  const { start } = node.range();
  return `${node.getRoot().relativeFilename?.() ?? node.getRoot().filename()}:${start.line + 1}:${start.column + 1}`;
}

const keyOf = (node: SgNode) => `${node.getRoot().filename()}:${node.range().start.index}:${node.range().end.index}`;

/** A 0.7 path in 0.8 syntax: `/:id/*rest` → `/{id}/{*rest}`, literal braces doubled. */
export function convertPath(path: string): string {
  return formatPath(parsePath(path));
}

// Paths ---------------------------------------------------------------------

/** Route and nest paths in 0.8 syntax. A `const` shared by several routes is changed once. */
export function migratePaths(root: SgNode): Change[] {
  const { findRoutes, findNests } = v7();
  const seen = new Set<string>();
  const changes: Change[] = [];
  for (const record of [...findRoutes(root), ...findNests(root)] as (Route | Nest)[]) {
    if (record.path === null || !record.pathLiteralNode) continue;
    const next = convertPath(record.path);
    const key = keyOf(record.pathLiteralNode);
    if (next === record.path || seen.has(key)) continue;
    seen.add(key);
    changes.push(record.pathLiteralNode.replace(rustString(next, record.pathLiteralNode)));
  }
  return changes;
}

/** `#[typed_path("/users/:id")]` (axum-extra's `TypedPath` derive) in 0.10 syntax. */
export function migrateTypedPaths(root: SgNode): Change[] {
  return root
    .findAll({ rule: { kind: "attribute", has: { kind: "identifier", regex: "^typed_path$", stopBy: "neighbor" } } })
    .flatMap((attr) => {
      const literal = attr.find({ rule: { kind: "string_literal" } });
      if (!literal) return [];
      const path = JSON.parse(literal.text()) as string;
      const next = convertPath(path);
      return next === path ? [] : [literal.replace(rustString(next, literal))];
    });
}

/** `.nest("/", r)` → `.merge(r)` and `.nest_service("/", s)` → `.fallback_service(s)`: 0.8 panics on a root nest. */
export function migrateRootNests(root: SgNode): Change[] {
  return v7()
    .findNests(root)
    .filter((n) => n.path === "/" || n.path === "")
    .flatMap((nest) => {
      const name = nest.node.field("function")!.field("field")!;
      return [name.replace(nest.kind === "nest" ? "merge" : "fallback_service"), remove(nest.pathNode)];
    });
}

/** Paths built at run time: the migration can't see them. */
export function pathFindings(root: SgNode): Finding[] {
  const { findRoutes, findNests } = v7();
  return [...findRoutes(root), ...findNests(root)]
    .filter((r) => r.path === null)
    .map((r) => {
      const template = r.pathNode.find({ rule: { kind: "token_tree" } })?.find({ rule: { kind: "string_literal" } })?.text() ?? "";
      const old = /(^|\/)[:*]/.test(JSON.parse(template || '""'));
      return {
        kind: old ? "problem" : "warning",
        node: r.pathNode,
        message: old
          ? `${where(r.pathNode)}: this path is built at run time with 0.7 captures; write them as {name} and {*name}`
          : `${where(r.pathNode)}: this path is built at run time; check it uses {name} and {*name} for captures`,
      } satisfies Finding;
    });
}

// Imports -------------------------------------------------------------------

/**
 * Remove a node and its line, keeping the comments around it (`remove()`
 * takes the comment above the node, which in Rust usually describes the item
 * an attribute is on, and a `//!` block above a `use`).
 */
export function removeLine(node: SgNode): Change {
  const edit = node.replace("");
  const source = node.getRoot().source();
  const start = node.range().start.index;
  const end = node.range().end.index;
  const lineStart = source.lastIndexOf("\n", start - 1) + 1;
  const before = source.slice(lineStart, start);
  const after = /^[ \t]*(\r?\n)?/.exec(source.slice(end))![0];
  if (before.trim() === "" && after.endsWith("\n")) {
    edit.startPos -= before.length;
    edit.endPos += after.length;
  }
  return edit;
}

/** A leaf of a `use` item: the node naming one import, and the path it imports. */
interface UseLeaf {
  node: SgNode;
  path: string[];
}

function pathOf(node: SgNode | null): string[] | null {
  if (!node) return null;
  if (node.is("identifier") || node.is("crate") || node.is("self") || node.is("super")) return [node.text()];
  if (node.is("scoped_identifier")) {
    const head = node.field("path") ? pathOf(node.field("path")) : [""];
    return head ? [...head, node.field("name")!.text()] : null;
  }
  return null;
}

function leavesOf(node: SgNode, prefix: string[], out: UseLeaf[]): void {
  if (node.is("scoped_use_list")) {
    const head = node.field("path") ? pathOf(node.field("path")) : [];
    const list = node.field("list");
    if (head && list) for (const c of list.children()) if (c.isNamed()) leavesOf(c, [...prefix, ...head], out);
    return;
  }
  if (node.is("use_list")) {
    for (const c of node.children()) if (c.isNamed()) leavesOf(c, prefix, out);
    return;
  }
  if (node.is("use_as_clause")) {
    const path = pathOf(node.field("path"));
    if (path) out.push({ node, path: [...prefix, ...path] });
    return;
  }
  if (node.is("self")) {
    out.push({ node, path: prefix });
    return;
  }
  const path = pathOf(node);
  if (path) out.push({ node, path: [...prefix, ...path] });
}

/** Every import of a file's `use` items, with its full path as written. */
export function useLeaves(root: SgNode): UseLeaf[] {
  const out: UseLeaf[] = [];
  for (const decl of root.findAll({ rule: { kind: "use_declaration" } })) {
    const arg = decl.field("argument");
    if (arg) leavesOf(arg, [], out);
  }
  return out;
}

/**
 * Remove one import: from its `{...}` group (a group left with one import
 * becomes a plain path), or the whole `use` item when it is the last one left.
 */
export function removeUseLeaf(leaf: SgNode, removed: Set<string> = new Set()): Change[] {
  removed.add(keyOf(leaf));
  const parent = leaf.parent();
  if (parent?.is("use_declaration")) return [removeLine(parent)];
  if (parent?.is("use_list")) {
    const left = parent.children().filter((c) => c.isNamed() && !removed.has(keyOf(c)));
    const group = parent.parent();
    if (!left.length) {
      if (group?.is("scoped_use_list")) return removeUseLeaf(group, removed);
      if (group?.is("use_declaration")) return [removeLine(group)];
    }
    if (left.length === 1 && group?.is("scoped_use_list") && group.field("path") && !left[0].is("self")) {
      return [group.replace(`${group.field("path")!.text()}::${left[0].text()}`)];
    }
  }
  return [remove(leaf)];
}

/** Remove several imports, a group going when all of its imports do. */
function removeUseLeaves(leaves: SgNode[]): Change[] {
  const removed = new Set(leaves.map(keyOf));
  const changes = new Map<string, Change>();
  for (const leaf of leaves) {
    for (const change of removeUseLeaf(leaf, removed)) changes.set(`${change.startPos}:${change.endPos}`, change);
  }
  // A group's removal covers its leaves' removals.
  const list = [...changes.values()];
  return list.filter((c) => !list.some((o) => o !== c && o.startPos <= c.startPos && c.endPos <= o.endPos && (o.endPos - o.startPos) > (c.endPos - c.startPos)));
}

// async_trait ---------------------------------------------------------------

const EXTRACTOR_TRAITS = new Set(["axum::extract::FromRequestParts", "axum::extract::FromRequest"]);

/**
 * `#[async_trait]` comes off `FromRequestParts`/`FromRequest` impls (0.8's
 * traits use `async fn` directly). On other traits, `#[axum::async_trait]`
 * becomes `#[async_trait::async_trait]` (0.8 no longer re-exports it). The
 * `axum::async_trait` import goes, and `use async_trait::async_trait` goes
 * when nothing in the file uses it any more.
 */
export function migrateAsyncTrait(root: SgNode): { changes: Change[]; needsAsyncTraitCrate: boolean } {
  const uses = v7().findAsyncTraitUses(root);
  const changes: Change[] = [];
  let needsAsyncTraitCrate = false;
  let keptFromCrate = 0;
  for (const use of uses) {
    if (use.traitApi && EXTRACTOR_TRAITS.has(use.traitApi)) changes.push(removeLine(use.node));
    else if (use.from === "axum") {
      const path = use.node.find({ rule: { kind: "attribute" } })!.children().find((c) => c.isNamed())!;
      changes.push(path.replace("async_trait::async_trait"));
      needsAsyncTraitCrate = true;
    } else keptFromCrate++;
  }
  const { apiOf } = v7();
  const stale = useLeaves(root).filter((leaf) => {
    const name = leaf.node.is("use_as_clause") ? leaf.node.field("path")! : leaf.node;
    if (apiOf(name) === "axum::async_trait" || leaf.path.join("::") === "axum::async_trait") return true;
    return leaf.path.join("::") === "async_trait::async_trait" && keptFromCrate === 0;
  });
  changes.push(...removeUseLeaves(stale.map((l) => l.node)));
  return { changes, needsAsyncTraitCrate };
}

// Option<X> extractors --------------------------------------------------------

/** Where each extractor's rejection type lives in 0.8 (`[module, name]`). */
const REJECTIONS: Record<string, [string, string]> = {
  "axum::extract::Query": ["axum::extract::rejection", "QueryRejection"],
  "axum::Form": ["axum::extract::rejection", "FormRejection"],
  "axum::extract::RawForm": ["axum::extract::rejection", "RawFormRejection"],
  "axum::Json": ["axum::extract::rejection", "JsonRejection"],
  "axum::extract::Path": ["axum::extract::rejection", "PathRejection"],
  "axum::extract::RawPathParams": ["axum::extract::rejection", "RawPathParamsRejection"],
  "axum::Extension": ["axum::extract::rejection", "ExtensionRejection"],
  "axum::extract::ConnectInfo": ["axum::extract::rejection", "ExtensionRejection"],
  "axum::extract::MatchedPath": ["axum::extract::rejection", "MatchedPathRejection"],
  "axum::extract::NestedPath": ["axum::extract::rejection", "NestedPathRejection"],
  "axum::extract::Multipart": ["axum::extract::multipart", "MultipartRejection"],
  "axum::body::Bytes": ["axum::extract::rejection", "BytesRejection"],
  "axum::extract::WebSocketUpgrade": ["axum::extract::ws::rejection", "WebSocketUpgradeRejection"],
  "axum::extract::Host": ["axum_extra::extract::rejection", "HostRejection"],
  "axum_extra::TypedHeader": ["axum_extra::typed_header", "TypedHeaderRejection"],
};

/** Extractors that can't fail: `Option` of them was always `Some`. */
const INFALLIBLE = new Set([
  "axum::extract::State",
  "axum::http::HeaderMap",
  "axum::http::Method",
  "axum::http::Uri",
  "axum::http::Version",
  "axum::http::request::Parts",
  "axum::extract::OriginalUri",
  "axum::extract::RawQuery",
  "axum_extra::extract::CookieJar",
]);

/** The 0.8 name of a 0.7 extractor (Host moved to axum-extra). */
const in08 = (api: string) => (api === "axum::extract::Host" ? "axum_extra::extract::Host" : api);

/** Whether 0.8 still accepts `Option<X>` for this 0.7 extractor. */
export function optionalIn08(api: string): boolean {
  return EXTRACTORS_08[in08(api)]?.optional === true;
}

/** Whether a `fn` or closure could be a handler: it is async (handlers return a future) and isn't a trait method. */
function couldBeHandler(fn: SgNode): boolean {
  if (fn.is("closure_expression")) return fn.field("body")?.is("async_block") === true || /^\s*async\b/.test(fn.text());
  if (fn.parent()?.is("declaration_list") && fn.parent()!.parent()?.is("impl_item") && fn.parent()!.parent()!.field("trait")) return false;
  return /\basync\b/.test(fn.children().find((c) => c.is("function_modifiers"))?.text() ?? "");
}

/** Every parameter of an async `fn` or closure typed `Option<X>` where X is an extractor (Axum's, or the crate's own). */
export function findOptionalExtractors(root: SgNode): Extractor[] {
  const { extractorsOf } = v7();
  return root
    .findAll({ rule: { any: [{ kind: "function_item" }, { kind: "closure_expression" }] } })
    .filter(couldBeHandler)
    .flatMap((fn) => extractorsOf(fn))
    .filter((e) => e.wrapper === "Option" && !e.extractorTypeNode.is("reference_type") && (e.api ? REJECTIONS[e.api] || INFALLIBLE.has(e.api) : e.impl));
}

/** Why `migrateOptionalExtractors` can't rewrite this parameter, or null. */
export function optionalExtractorProblem(e: Extractor): string | null {
  const fn = e.node.parent()?.parent();
  const body = fn?.field("body");
  if (e.binding && !(body?.is("block") || body?.is("async_block"))) return `${where(e.node)}: Option<${e.extractorTypeNode.text()}> in a closure without a block body; give it one`;
  if (!e.api && e.impl) {
    if (!e.impl.rejectionNode) return `${where(e.node)}: Option<${e.extractorTypeNode.text()}>: its extractor impl has no Rejection type to name`;
    if (e.impl.node.getRoot().filename() !== e.node.getRoot().filename()) {
      return `${where(e.node)}: Option<${e.extractorTypeNode.text()}> doesn't extract in 0.8 (no OptionalFromRequestParts impl); write Result<${e.extractorTypeNode.text()}, ${e.impl.rejectionNode.text()}> and .ok() it, or implement OptionalFromRequestParts`;
    }
  }
  return null;
}

/**
 * `x: Option<Query<T>>` → `x: Result<Query<T>, QueryRejection>`, with
 * `let x = x.ok();` first in the body: 0.7's meaning, None on any rejection.
 * Several parameters of one function share one inserted line each, in one edit.
 */
export function migrateOptionalExtractors(extractors: Extractor[]): Change[] {
  const changes: Change[] = [];
  const lets = new Map<string, { brace: SgNode; block: SgNode; statements: string[] }>();
  for (const e of extractors) {
    const problem = optionalExtractorProblem(e);
    if (problem) throw new Error(problem);
    let rejection: string;
    if (e.api && INFALLIBLE.has(e.api)) {
      const { name, edit } = ensureImport(e.node, { from: "std::convert", name: "Infallible" });
      if (edit) changes.push(edit);
      rejection = name;
    } else if (e.api) {
      const [from, item] = REJECTIONS[e.api];
      const { name, edit } = ensureImport(e.node, { from, name: item });
      if (edit) changes.push(edit);
      rejection = name;
    } else {
      rejection = e.impl!.rejectionNode!.text();
    }
    const result = `Result<${e.extractorTypeNode.text()}, ${rejection}>`;
    const name = e.binding?.replace(/^mut /, "") ?? null;
    if (!name) {
      changes.push(e.typeNode.replace(result));
      continue;
    }
    // The parameter loses its `mut`; the `let` gets it.
    changes.push(e.node.replace(`${name}: ${result}`));
    if (name.startsWith("_")) continue;
    const fn = e.node.parent()!.parent()!;
    let block = fn.field("body")!;
    if (block.is("async_block")) block = block.children().find((c) => c.is("block"))!;
    const key = keyOf(block);
    const entry = lets.get(key) ?? { brace: block.children()[0], block, statements: [] };
    entry.statements.push(`let ${e.binding!.startsWith("mut ") ? "mut " : ""}${name} = ${name}.ok();`);
    lets.set(key, entry);
  }
  for (const { brace, block, statements } of lets.values()) {
    const indent = indentIn(block);
    const empty = !block.children().some((c) => c.isNamed());
    changes.push(brace.replace(`{${statements.map((s) => `\n${indent}${s}`).join("")}${empty ? "\n" : ""}`));
  }
  return changes;
}

function indentIn(block: SgNode): string {
  const first = block.children().find((c) => c.isNamed());
  const source = block.getRoot().source();
  if (first) {
    const lineStart = source.lastIndexOf("\n", first.range().start.index - 1) + 1;
    const indent = /^[ \t]*/.exec(source.slice(lineStart))![0];
    if (source.slice(lineStart, first.range().start.index).trim() === "") return indent;
  }
  const lineStart = source.lastIndexOf("\n", block.range().start.index - 1) + 1;
  return `${/^[ \t]*/.exec(source.slice(lineStart))![0]}    `;
}

/** `Option<X>` extractors kept as `Option`: they compile in 0.8 with a different meaning. */
export function optionalWarnings(root: SgNode, options: MigrateOptions = {}): Finding[] {
  if (options.exactOptional) return [];
  return findOptionalExtractors(root)
    .filter((e) => e.api && optionalIn08(e.api))
    .map((e) => ({
      kind: "warning",
      node: e.node,
      message: `${where(e.node)}: Option<${e.extractorTypeNode.text()}> now is None only when it is absent and rejects the request when it is invalid (0.7: None on any rejection); pass exactOptional to keep 0.7's meaning`,
    }));
}

/** The `Option<X>` parameters to rewrite: those 0.8 can't extract, or all with `exactOptional`. */
export function optionalsToRewrite(root: SgNode, options: MigrateOptions = {}): Extractor[] {
  return findOptionalExtractors(root).filter((e) => options.exactOptional || !e.api || !optionalIn08(e.api));
}

/** `#[derive(FromRequestParts)]` structs with an `Option<X>` field 0.8 can't extract. */
export function deriveFindings(root: SgNode): Finding[] {
  const { findExtractorDerives, apiOf } = v7();
  return findExtractorDerives(root).flatMap((d) =>
    d.fieldTypeNodes.flatMap((t) => {
      if (!t.is("generic_type") || t.field("type")?.text() !== "Option") return [];
      const inner = t.field("type_arguments")?.children().find((c) => c.isNamed());
      const base = inner?.is("generic_type") ? inner.field("type") : inner;
      const api = apiOf(base);
      if (api && optionalIn08(api)) return [];
      return [{ kind: "problem", node: t, message: `${where(t)}: ${t.text()} in a #[derive(${d.kind === "parts" ? "FromRequestParts" : "FromRequest"})] struct doesn't extract in 0.8; make it Result<_, _> or give the type an Optional impl` } satisfies Finding];
    }),
  );
}

// Host ----------------------------------------------------------------------

/** `axum::extract::Host` → `axum_extra::extract::Host`. Returns whether the crate now needs axum-extra. */
export function migrateHost(root: SgNode): { changes: Change[]; needsAxumExtra: boolean } {
  const { apiOf, findApiRefs } = v7();
  const changes: Change[] = [];
  const leaves = useLeaves(root).filter((l) => apiOf(l.node.is("use_as_clause") ? l.node.field("path") : l.node) === "axum::extract::Host" || l.path.join("::") === "axum::extract::Host");
  for (const leaf of leaves) {
    const path = leaf.node.is("use_as_clause") ? leaf.node.field("path")! : leaf.node;
    const declaration = leaf.node.ancestors().find((a) => a.is("use_declaration"))!;
    if (leaf.node.parent()?.is("use_declaration")) {
      changes.push(path.replace("axum_extra::extract::Host"));
      continue;
    }
    const alias = leaf.node.is("use_as_clause") ? ` as ${leaf.node.field("alias")!.text()}` : "";
    changes.push(...removeUseLeaf(leaf.node), insertAfter(declaration, `use axum_extra::extract::Host${alias};`));
  }
  for (const ref of findApiRefs(root)) {
    if (ref.api === "axum::extract::Host" && ref.node.text().includes("::")) changes.push(ref.node.replace("axum_extra::extract::Host"));
  }
  const used = leaves.length > 0 || findApiRefs(root).some((r) => r.api === "axum::extract::Host");
  return { changes, needsAxumExtra: used };
}

// WebSockets ----------------------------------------------------------------

const endsWithInto = (node: SgNode) => /\.into\(\)\s*$/.test(node.text());
const simple = (node: SgNode) => /^(identifier|field_expression|call_expression|macro_invocation|scoped_identifier|string_literal|index_expression|method_call_expression)$/.test(String(node.kind()));

function into(node: SgNode): Change {
  return node.replace(simple(node) ? `${node.text()}.into()` : `(${node.text()}).into()`);
}

/**
 * Message payloads are `Utf8Bytes`/`Bytes` in 0.8: `.into()` on what
 * `Message::Text(..)`, `Binary`, `Ping` and `Pong` are built from, and on a
 * `CloseFrame`'s reason. `socket.close()` (gone in 0.8) becomes
 * `socket.send(Message::Close(None))`, the socket made `mut`.
 */
export function migrateWebSockets(root: SgNode): Change[] {
  const { findMessageUses, findCloseFrames, findSocketCloses } = v7();
  const changes: Change[] = [];
  for (const m of findMessageUses(root)) {
    if (m.role !== "build" || m.variant === "Close" || !m.payloadNode || endsWithInto(m.payloadNode)) continue;
    changes.push(into(m.payloadNode));
  }
  for (const f of findCloseFrames(root)) {
    if (f.reasonNode && !endsWithInto(f.reasonNode)) {
      if (f.reasonNode.is("shorthand_field_initializer")) changes.push(f.reasonNode.replace(`reason: ${f.reasonNode.text()}.into()`));
      else {
        // 0.7's reason is a `Cow<str>`, which `Utf8Bytes` has no `From` for: `Cow::from(x)` becomes `x.into()`.
        const cow = f.reasonNode.is("call_expression") ? /^(?:(?:std::)?borrow::)?Cow::(?:from|Borrowed|Owned)$/.exec(f.reasonNode.field("function")?.text() ?? "") : null;
        const inner = cow ? f.reasonNode.field("arguments")!.children().filter((c) => c.isNamed()) : [];
        changes.push(cow && inner.length === 1 ? f.reasonNode.replace(simple(inner[0]) ? `${inner[0].text()}.into()` : `(${inner[0].text()}).into()`) : into(f.reasonNode));
      }
    }
  }
  const madeMutable = new Set<string>();
  for (const close of findSocketCloses(root)) {
    const { name, edit } = ensureImport(root, { from: "axum::extract::ws", name: "Message" });
    if (edit) changes.push(edit);
    const receiver = close.node.field("function")!.field("value")!;
    changes.push(close.node.replace(`${receiver.text()}.send(${name}::Close(None))`));
    const key = keyOf(close.socket.node);
    if (!close.socket.mutable && !madeMutable.has(key)) {
      madeMutable.add(key);
      const pattern = close.socket.node.is("parameter") ? close.socket.node.field("pattern")! : close.socket.node;
      changes.push(pattern.replace(`mut ${pattern.text()}`));
    }
  }
  return changes;
}

// serve ---------------------------------------------------------------------

/** `axum::serve(l, app).tcp_nodelay(true)` → `axum::serve(l.tap_io(|tcp| ...), app)` with `ListenerExt` imported. */
export function migrateServe(root: SgNode): Change[] {
  const changes: Change[] = [];
  for (const s of v7().findServes(root)) {
    if (!s.nodelayNode) continue;
    const arg = s.nodelayNode.field("arguments")!.children().find((c) => c.isNamed());
    const serveText = s.node.text();
    const base = s.node.range().start.index;
    const l = s.listenerNode.range();
    let call = serveText;
    if (arg?.text() !== "false") {
      const { edit } = ensureImport(root, { from: "axum::serve", name: "ListenerExt" });
      if (edit) changes.push(edit);
      const listener = s.listenerNode.text();
      const wrapped = `${simple(s.listenerNode) ? listener : `(${listener})`}.tap_io(|tcp| {\n${indentAt(s.node)}    let _ = tcp.set_nodelay(true);\n${indentAt(s.node)}})`;
      call = serveText.slice(0, l.start.index - base) + wrapped + serveText.slice(l.end.index - base);
    }
    // Everything chained between serve(..) and tcp_nodelay(..), kept.
    const nodelayFn = s.nodelayNode.field("function")!;
    const between = nodelayFn.field("value")!.text().slice(serveText.length);
    changes.push(s.nodelayNode.replace(call + between));
  }
  return changes;
}

function indentAt(node: SgNode): string {
  const source = node.getRoot().source();
  const start = source.lastIndexOf("\n", node.range().start.index - 1) + 1;
  return /^[ \t]*/.exec(source.slice(start))![0];
}

// Path arity ----------------------------------------------------------------

/** `Path<(A, B)>` in a handler whose route has another number of captures: 0.8 rejects the request. */
export function pathArityFindings(root: SgNode): Finding[] {
  const { findRoutes, handlerOf } = v7();
  return findRoutes(root).flatMap((route) => {
    if (route.path === null) return [];
    return route.handlerNodes.flatMap((h) =>
      handlerOf(h).extractors.flatMap((e) => {
        if (e.api !== "axum::extract::Path") return [];
        const arg = e.extractorTypeNode.field("type_arguments")?.children().find((c) => c.isNamed());
        if (!arg?.is("tuple_type")) return [];
        const arity = arg.children().filter((c) => c.isNamed()).length;
        if (arity === route.params.length) return [];
        return [{ kind: "problem", node: e.node, message: `${where(e.node)}: Path<${arg.text()}> takes ${arity} values but ${route.path} has ${route.params.length} captures; 0.8 rejects the request` } satisfies Finding];
      }),
    );
  });
}

// The file ------------------------------------------------------------------

/** What `migrateFile` leaves to a person, read before the edits. */
export function findFindings(root: SgNode, options: MigrateOptions = {}): Finding[] {
  return [
    ...pathFindings(root),
    ...optionalsToRewrite(root, options).flatMap((e) => {
      const problem = optionalExtractorProblem(e);
      return problem ? [{ kind: "problem", node: e.node, message: problem } satisfies Finding] : [];
    }),
    ...optionalWarnings(root, options),
    ...deriveFindings(root),
    ...pathArityFindings(root),
  ];
}

/** What the crate's Cargo.toml needs after this file's migration. */
export interface CrateNeeds {
  /** It now imports `axum_extra::extract::Host`. */
  axumExtra: boolean;
  /** It uses axum-extra's `Multipart`, no longer a default feature of axum-extra 0.10. */
  multipart: boolean;
  /** It now names `async_trait::async_trait`. */
  asyncTrait: boolean;
}

/** Every rewrite for one file, and what its crate's manifest needs. */
export function migrateFile(root: SgNode, options: MigrateOptions = {}): { changes: Change[]; needs: CrateNeeds } {
  const asyncTrait = migrateAsyncTrait(root);
  const host = migrateHost(root);
  const changes = [
    ...migratePaths(root),
    ...migrateTypedPaths(root),
    ...migrateRootNests(root),
    ...asyncTrait.changes,
    ...host.changes,
    ...migrateOptionalExtractors(optionalsToRewrite(root, options).filter((e) => !optionalExtractorProblem(e))),
    ...migrateWebSockets(root),
    ...migrateServe(root),
  ];
  const multipart = v7().findApiRefs(root).some((r) => r.api === "axum_extra::extract::Multipart") || useLeaves(root).some((l) => /^axum_extra::extract(::multipart)?::Multipart$/.test(l.path.join("::")));
  return { changes: unique(changes), needs: { axumExtra: host.needsAxumExtra, multipart, asyncTrait: asyncTrait.needsAsyncTraitCrate } };
}

/** Changes without duplicates (one import asked for twice). */
export function unique(changes: Change[]): Change[] {
  const seen = new Map<string, Change>();
  for (const c of changes) seen.set(`${c.startPos}:${c.endPos}:${c.insertedText}`, c);
  return [...seen.values()];
}
