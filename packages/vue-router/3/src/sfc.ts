// Reads Vue single-file components with jssg's public APIs only. jssg has no
// Vue grammar, and its HTML grammar breaks on `<` inside `{{ }}`, so this file
// splits a .vue file into blocks itself, tokenizes the template itself, and
// parses each script block and template expression with `parse(lang, text)`.
//
// Edits can only be committed from nodes of the file's own tree, so an edit
// made on a block (a script, or one template expression) is lifted back: the
// block's new text is spliced into the file and the smallest node of the
// file's HTML tree that holds the splice is replaced.

import { parse, type Edit, type SgNode } from "codemod/ast-grep";

// ---------------------------------------------------------------- positions

/** Byte offset (what jssg's ranges count) to a JS string index in `text`. */
export function byteToIndex(text: string, byte: number): number {
  let bytes = 0;
  let i = 0;
  while (i < text.length && bytes < byte) {
    const code = text.codePointAt(i)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    i += code > 0xffff ? 2 : 1;
  }
  return i;
}

/** A node's start and end as JS string indexes into its root's text. */
export function indexRange(node: SgNode): { start: number; end: number } {
  const text = node.getRoot().source();
  const range = node.range();
  return { start: byteToIndex(text, range.start.index), end: byteToIndex(text, range.end.index) };
}

/** `src/App.vue:12`, for error messages. */
export function lineOf(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

// ---------------------------------------------------------------- template tokens

export interface TemplateAttr {
  /** The attribute as written: `:class`, `@click.prevent`, `v-model`. */
  name: string;
  /** The value without quotes, or null for a bare attribute. */
  value: string | null;
  start: number;
  end: number;
  nameStart: number;
  nameEnd: number;
  /** Where the value's text starts and ends (inside the quotes). */
  valueStart: number;
  valueEnd: number;
}

export interface TemplateElement {
  type: "element";
  tag: string;
  start: number;
  /** End of the start tag (after `>`). */
  startTagEnd: number;
  /** Start of `</tag>`, or the element's end when it has none. */
  endTagStart: number;
  end: number;
  selfClosing: boolean;
  attrs: TemplateAttr[];
  children: TemplateChild[];
  parent: TemplateElement | null;
}

export interface TemplateText {
  type: "text";
  start: number;
  end: number;
}

export interface TemplateInterpolation {
  type: "interpolation";
  start: number;
  end: number;
  /** The expression inside `{{ }}`. */
  exprStart: number;
  exprEnd: number;
}

export interface TemplateComment {
  type: "comment";
  start: number;
  end: number;
}

export type TemplateChild = TemplateElement | TemplateText | TemplateInterpolation | TemplateComment;

const VOID = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr",
]);

/**
 * Tokenizes `text[from, to)` into elements, text, `{{ }}` interpolations and
 * comments. `raw(tag, depth)` says which elements hold raw text (their
 * content isn't tokenized).
 */
export function tokenize(
  text: string,
  from: number,
  to: number,
  raw: (tag: string, depth: number, attrs: TemplateAttr[]) => boolean,
): TemplateChild[] {
  const top: TemplateChild[] = [];
  const stack: TemplateElement[] = [];
  const add = (child: TemplateChild) => {
    const parent = stack[stack.length - 1];
    if (parent) parent.children.push(child);
    else top.push(child);
  };
  let i = from;
  let textStart = -1;
  const flushText = (end: number) => {
    if (textStart >= 0 && end > textStart) add({ type: "text", start: textStart, end });
    textStart = -1;
  };
  while (i < to) {
    if (text.startsWith("<!--", i)) {
      flushText(i);
      const close = text.indexOf("-->", i + 4);
      const end = close < 0 || close + 3 > to ? to : close + 3;
      add({ type: "comment", start: i, end });
      i = end;
      continue;
    }
    if (text.startsWith("{{", i)) {
      const close = text.indexOf("}}", i + 2);
      if (close >= 0 && close + 2 <= to) {
        flushText(i);
        add({ type: "interpolation", start: i, end: close + 2, exprStart: i + 2, exprEnd: close });
        i = close + 2;
        continue;
      }
    }
    if (text[i] === "<" && text[i + 1] === "/" && /[A-Za-z]/.test(text[i + 2] ?? "")) {
      flushText(i);
      const close = text.indexOf(">", i);
      const end = close < 0 || close >= to ? to : close + 1;
      const tag = text.slice(i + 2, end - 1).trim();
      // Close the nearest open element with this tag; unclosed ones above it end here.
      for (let k = stack.length - 1; k >= 0; k--) {
        if (stack[k].tag !== tag) continue;
        while (stack.length > k + 1) {
          const open = stack.pop()!;
          open.endTagStart = i;
          open.end = i;
        }
        const el = stack.pop()!;
        el.endTagStart = i;
        el.end = end;
        break;
      }
      i = end;
      continue;
    }
    if (text[i] === "<" && /[A-Za-z]/.test(text[i + 1] ?? "")) {
      flushText(i);
      const el = readStartTag(text, i, to);
      el.parent = stack[stack.length - 1] ?? null;
      add(el);
      i = el.startTagEnd;
      if (el.selfClosing || VOID.has(el.tag.toLowerCase())) continue;
      if (raw(el.tag, stack.length, el.attrs)) {
        const close = findClose(text, el.tag, i, to);
        el.endTagStart = close.start;
        el.end = close.end;
        i = close.end;
        continue;
      }
      stack.push(el);
      continue;
    }
    if (textStart < 0) textStart = i;
    i++;
  }
  flushText(to);
  // Unclosed elements run to the end.
  for (const el of stack) {
    el.endTagStart = to;
    el.end = to;
  }
  return top;
}

function findClose(text: string, tag: string, from: number, to: number): { start: number; end: number } {
  const lower = text.toLowerCase();
  const start = lower.indexOf(`</${tag.toLowerCase()}`, from);
  if (start < 0 || start >= to) return { start: to, end: to };
  const close = text.indexOf(">", start);
  return { start, end: close < 0 ? to : close + 1 };
}

function readStartTag(text: string, start: number, to: number): TemplateElement {
  let i = start + 1;
  const nameStart = i;
  while (i < to && !/[\s/>]/.test(text[i])) i++;
  const tag = text.slice(nameStart, i);
  const attrs: TemplateAttr[] = [];
  let selfClosing = false;
  while (i < to) {
    while (i < to && /\s/.test(text[i])) i++;
    if (text[i] === ">") {
      i++;
      break;
    }
    if (text[i] === "/" && text[i + 1] === ">") {
      selfClosing = true;
      i += 2;
      break;
    }
    if (text[i] === "/") {
      i++;
      continue;
    }
    const aStart = i;
    // `[` opens a dynamic argument (`:[key]`), which may hold `=` or spaces.
    let bracket = 0;
    while (i < to) {
      const c = text[i];
      if (c === "[") bracket++;
      else if (c === "]") bracket--;
      else if (bracket <= 0 && (/[\s=>]/.test(c) || (c === "/" && text[i + 1] === ">"))) break;
      i++;
    }
    const aNameEnd = i;
    let j = i;
    while (j < to && /\s/.test(text[j])) j++;
    if (text[j] === "=") {
      j++;
      while (j < to && /\s/.test(text[j])) j++;
      const quote = text[j];
      if (quote === '"' || quote === "'") {
        const close = text.indexOf(quote, j + 1);
        const valueEnd = close < 0 || close >= to ? to : close;
        attrs.push({
          name: text.slice(aStart, aNameEnd),
          value: text.slice(j + 1, valueEnd),
          start: aStart,
          end: Math.min(valueEnd + 1, to),
          nameStart: aStart,
          nameEnd: aNameEnd,
          valueStart: j + 1,
          valueEnd,
        });
        i = Math.min(valueEnd + 1, to);
      } else {
        const vStart = j;
        while (j < to && !/[\s>]/.test(text[j])) j++;
        attrs.push({
          name: text.slice(aStart, aNameEnd),
          value: text.slice(vStart, j),
          start: aStart,
          end: j,
          nameStart: aStart,
          nameEnd: aNameEnd,
          valueStart: vStart,
          valueEnd: j,
        });
        i = j;
      }
    } else {
      attrs.push({
        name: text.slice(aStart, aNameEnd),
        value: null,
        start: aStart,
        end: aNameEnd,
        nameStart: aStart,
        nameEnd: aNameEnd,
        valueStart: aNameEnd,
        valueEnd: aNameEnd,
      });
    }
  }
  return {
    type: "element",
    tag,
    start,
    startTagEnd: i,
    endTagStart: i,
    end: i,
    selfClosing,
    attrs,
    children: [],
    parent: null,
  };
}

/** Every element under `children`, depth first, in source order. */
export function walkElements(children: readonly TemplateChild[], visit: (el: TemplateElement) => void): void {
  for (const child of children) {
    if (child.type !== "element") continue;
    visit(child);
    walkElements(child.children, visit);
  }
}

// ---------------------------------------------------------------- blocks

/** What a parsed block holds, which decides how its text is wrapped for the parser and unwrapped after edits. */
export type BlockKind =
  /** A `<script>` or `<script setup>` block's content. */
  | "script"
  /** A JS expression: `:prop`, `v-if`, `{{ }}`. Parsed as `(EXPR)`. */
  | "expression"
  /** Statements, or an expression: a `v-on` handler. */
  | "statements"
  /** Function parameters: `v-slot`, `slot-scope`. Parsed as `(PARAMS) => 0`. */
  | "params"
  /** `v-for`'s `alias in source`. Parsed as `(ALIAS) => (SOURCE)`. */
  | "for";

export interface Block {
  id: number;
  kind: BlockKind;
  /** Grammar: typescript, tsx or javascript. */
  lang: string;
  /** The file the block is in (`relativeFilename()`), or "" for parsed text. */
  file: string;
  /** The .vue file's root node, which edits to the block are lifted to. */
  owner: SgNode;
  /** The file's text the block was read from. */
  fileText: string;
  /** Where the block's text is in the file. */
  start: number;
  end: number;
  /** The parsed block's root node. */
  root: SgNode;
  /** `v-for` only: `in` or `of`, and whether the alias had parentheses. */
  forSeparator?: string;
}

const MARK = /\/\*@vue-block:(\d+)\*\/\s*$/;

type BlockLocation = Omit<Block, "root" | "owner"> & { path: string };

/** All Vue-family models share block locations, never AST handles. A reparse
 * of the same source and range uses the same ID for cross-model edits. */
interface Shared {
  blocks: Map<number, BlockLocation>;
  files: Map<string, Map<string, Map<string, number>>>;
  nextId: number;
}
const shared: Shared = ((globalThis as Record<symbol, Shared>)[Symbol.for("@codemod-models/vue-sfc-locations")] ??= {
  blocks: new Map(),
  files: new Map(),
  nextId: 1,
});

/** The block a node from a parsed block is in, or null for a node of a file. */
export function blockOf(node: SgNode): Block | null {
  const parsed = node.getRoot();
  const found = MARK.exec(parsed.source());
  const location = found && shared.blocks.get(Number(found[1]));
  if (!location) return null;
  const { path, ...block } = location;
  const owner = (path ? parse({ path, text: block.fileText }, { language: "html" }) : parse("html", block.fileText)).root();
  return { ...block, owner, root: parsed.root() };
}

/** Parses `text` (a block's content in the file) as `kind`. Throws when the grammar finds an error. */
export function parseBlock(
  kind: BlockKind,
  lang: string,
  owner: SgNode,
  fileText: string,
  start: number,
  end: number,
): Block {
  const ownerRoot = owner.getRoot();
  const path = ownerRoot.filename();
  const file = ownerRoot.relativeFilename();
  let versions = shared.files.get(path);
  if (!versions) shared.files.set(path, (versions = new Map()));
  let ids = versions.get(fileText);
  if (!ids) versions.set(fileText, (ids = new Map()));
  const key = [kind, lang, start, end].join(":");
  const id = ids.get(key) ?? shared.nextId++;
  const text = fileText.slice(start, end);
  let source: string;
  let forSeparator: string | undefined;
  switch (kind) {
    case "script":
      source = `${text}\n/*@vue-block:${id}*/`;
      break;
    case "expression":
      source = `(${text}\n)/*@vue-block:${id}*/`;
      break;
    case "statements":
      source = `${text}\n/*@vue-block:${id}*/`;
      break;
    case "params":
      source = `(${text}\n) => 0/*@vue-block:${id}*/`;
      break;
    case "for": {
      const split = splitFor(text);
      if (!split) throw new Error(`${file}:${lineOf(fileText, start)}: v-for="${text}" has no "in" or "of"`);
      forSeparator = split.separator;
      const alias = split.alias.trim();
      const params = alias.startsWith("(") ? alias : `(${alias})`;
      source = `${params} => (${split.source}\n)/*@vue-block:${id}*/`;
      break;
    }
  }
  const root = parse(lang, source).root();
  // The parser recovers from errors; an ERROR node or an empty (missing) identifier means it had to.
  if (kind !== "script" && (root.find({ rule: { kind: "ERROR" } }) || root.findAll({ rule: { kind: "identifier" } }).some((n) => n.text() === ""))) {
    throw new Error(`${file}:${lineOf(fileText, start)}: \`${text}\` doesn't parse`);
  }
  const block: Block = { id, kind, lang, file, owner, fileText, start, end, root, forSeparator };
  ids.set(key, id);
  shared.blocks.set(id, { path, id, kind, lang, file, fileText, start, end, forSeparator });
  return block;
}

function splitFor(text: string): { alias: string; source: string; separator: string } | null {
  const found = /^([\s\S]*?)\s+(in|of)\s+([\s\S]*)$/.exec(text);
  if (!found) return null;
  return { alias: found[1], separator: found[2], source: found[3] };
}

/** The node a block's content parses to: the program, the expression, the arrow function. */
export function contentOf(block: Block): SgNode | null {
  const program = block.root;
  switch (block.kind) {
    case "script":
    case "statements":
      return program;
    case "expression": {
      const statement = program.children().find((c) => c.is("expression_statement"));
      const paren = statement?.children().find((c) => c.is("parenthesized_expression"));
      return paren?.children().find((c) => c.isNamed() && !c.is("comment")) ?? null;
    }
    case "params":
    case "for": {
      const statement = program.children().find((c) => c.is("expression_statement"));
      return statement?.children().find((c) => c.is("arrow_function")) ?? null;
    }
  }
}

/** A block's new content in the file, after `edits` on its root. */
function rewrittenContent(block: Block, edits: Edit[]): string {
  const source = block.root.commitEdits(edits).replace(MARK, "");
  switch (block.kind) {
    case "script":
    case "statements":
      return source.replace(/\n$/, "");
    case "expression": {
      const found = /^\(([\s\S]*)\n\)$/.exec(source);
      if (!found) return source;
      return found[1];
    }
    case "params": {
      const found = /^\(([\s\S]*)\n\) => 0$/.exec(source);
      if (!found) throw new Error(`${block.file}:${lineOf(block.fileText, block.start)}: the edit changed the slot's parameters into something else`);
      return found[1];
    }
    case "for": {
      const reparsed = parse(block.lang, source).root();
      const arrow = reparsed.find({ rule: { kind: "arrow_function" } });
      const params = arrow?.field("parameters") ?? arrow?.field("parameter");
      const body = arrow?.field("body");
      if (!params || !body) throw new Error(`${block.file}:${lineOf(block.fileText, block.start)}: the edit broke v-for's alias or source`);
      const original = splitFor(block.fileText.slice(block.start, block.end))!;
      const aliasText = original.alias.trim().startsWith("(") || params.text().includes(",") ? params.text() : params.text().replace(/^\((.*)\)$/s, "$1");
      const bodyText = body.text().replace(/^\(([\s\S]*)\n\)$/, "$1");
      return `${aliasText} ${block.forSeparator} ${bodyText}`;
    }
  }
}

// ---------------------------------------------------------------- the file

export interface ScriptBlock {
  /** The script's content as parsed (the program node). */
  node: SgNode;
  /** `ts`, `tsx`, `js`, `jsx`. */
  lang: string;
  /** Whether this is `<script setup>`. */
  setup: boolean;
  /** Attributes of the `<script>` tag. */
  attrs: Record<string, string | true>;
  start: number;
  end: number;
}

export interface StyleBlock {
  lang: string;
  scoped: boolean;
  module: boolean;
  attrs: Record<string, string | true>;
  /** The CSS as written. */
  text: string;
  start: number;
  end: number;
}

export interface Sfc {
  /** The file's root node (as `parse(file, { language: "html" })` gives it). */
  node: SgNode;
  /** `src/App.vue`, or "" for parsed text. */
  file: string;
  text: string;
  template: TemplateBlock | null;
  script: ScriptBlock | null;
  scriptSetup: ScriptBlock | null;
  styles: StyleBlock[];
  /** Other top-level blocks (`<i18n>`, `<docs>`). */
  customBlocks: { tag: string; attrs: Record<string, string | true>; start: number; end: number }[];
}

export interface TemplateBlock {
  /** `html`, or `pug` and the like (not read). */
  lang: string;
  attrs: Record<string, string | true>;
  /** The template's top-level children. */
  children: TemplateChild[];
  /** The `<template>` element itself. */
  element: TemplateElement;
  start: number;
  end: number;
}

/** Whether `root` is the root of a .vue file (or text parsed as one). */
export function isSfcRoot(root: SgNode): boolean {
  const top = fileRootOf(root);
  return top.is("document") || top.getRoot().filename().endsWith(".vue");
}

/** The file's root: a .vue file's root for a node of one of its blocks. */
export function fileRootOf(node: SgNode): SgNode {
  return (blockOf(node)?.owner ?? node).getRoot().root();
}

/** Reads the SFC `root` is the root of (`parse(file, { language: "html" }).root()`). */
export function sfcOf(root: SgNode): Sfc {
  const top = fileRootOf(root);
  const text = top.getRoot().source();
  const file = top.getRoot().relativeFilename();
  // tree-sitter's document may start after leading whitespace; positions here are into the whole text.
  const fullText = text;
  const children = tokenize(fullText, 0, fullText.length, (tag, depth, attrs) => {
    if (depth > 0) return /^(script|style)$/i.test(tag);
    if (tag !== "template") return true;
    const lang = attrValue(attrs, "lang");
    return typeof lang === "string" && lang !== "html";
  });
  const sfc: Sfc = { node: top, file, text: fullText, template: null, script: null, scriptSetup: null, styles: [], customBlocks: [] };
  for (const child of children) {
    if (child.type !== "element") continue;
    const attrs = attrMap(child.attrs);
    const start = child.startTagEnd;
    const end = child.endTagStart;
    if (child.tag === "template" && !sfc.template) {
      const lang = typeof attrs.lang === "string" ? attrs.lang : "html";
      sfc.template = { lang, attrs, children: child.children, element: child, start, end };
    } else if (child.tag === "script") {
      const lang = typeof attrs.lang === "string" ? attrs.lang : "js";
      const block = parseBlock("script", grammarOf(lang), top, fullText, start, end);
      const script: ScriptBlock = { node: block.root, lang, setup: attrs.setup !== undefined, attrs, start, end };
      if (script.setup) sfc.scriptSetup = script;
      else sfc.script = script;
    } else if (child.tag === "style") {
      sfc.styles.push({
        lang: typeof attrs.lang === "string" ? attrs.lang : "css",
        scoped: attrs.scoped !== undefined,
        module: attrs.module !== undefined,
        attrs,
        text: fullText.slice(start, end),
        start,
        end,
      });
    } else {
      sfc.customBlocks.push({ tag: child.tag, attrs, start, end });
    }
  }
  return sfc;
}

/** The grammar for a script `lang`. */
export function grammarOf(lang: string): string {
  if (lang === "ts") return "typescript";
  if (lang === "tsx") return "tsx";
  return "javascript";
}

/** The grammar template expressions are parsed with: TypeScript when a script is. */
export function expressionGrammar(sfc: Sfc): string {
  const lang = sfc.scriptSetup?.lang ?? sfc.script?.lang ?? "js";
  return lang === "ts" || lang === "tsx" ? "typescript" : "javascript";
}

function attrValue(attrs: TemplateAttr[], name: string): string | true | undefined {
  const attr = attrs.find((a) => a.name === name);
  if (!attr) return undefined;
  return attr.value ?? true;
}

export function attrMap(attrs: TemplateAttr[]): Record<string, string | true> {
  const map: Record<string, string | true> = {};
  for (const attr of attrs) map[attr.name] = attr.value ?? true;
  return map;
}

/** The roots to read JS from: the file's own root, or a .vue file's script blocks. */
export function scriptRoots(root: SgNode): SgNode[] {
  const top = root.getRoot().root();
  if (blockOf(root)) return [top];
  if (!isSfcRoot(top)) return [top];
  const sfc = sfcOf(top);
  return [sfc.script?.node, sfc.scriptSetup?.node].filter((n): n is SgNode => !!n);
}

// ---------------------------------------------------------------- edits back to the file

/** A change to a file's text, in JS string indexes. */
export interface Splice {
  start: number;
  end: number;
  text: string;
}

/** Splices for edits made on nodes of parsed blocks: each block's new content in the file. */
export function blockSplices(edits: ReadonlyArray<{ node: SgNode; edit: Edit }>): Splice[] {
  const byBlock = new Map<number, { block: Block; edits: Edit[] }>();
  for (const { node, edit } of edits) {
    const block = blockOf(node);
    if (!block) throw new Error("blockSplices(): the node is not in a block parsed from a .vue file");
    const entry = byBlock.get(block.id) ?? { block, edits: [] };
    entry.edits.push(edit);
    byBlock.set(block.id, entry);
  }
  return [...byBlock.values()].map(({ block, edits }) => ({
    start: block.start,
    end: block.end,
    text: rewrittenContent(block, edits),
  }));
}

/**
 * Edits on `root` (a .vue file's root) that make `splices`: each group of
 * splices replaces the smallest node of the HTML tree that holds it.
 * Throws when two splices overlap.
 */
export function spliceEdits(root: SgNode, splices: readonly Splice[], what = "edit"): Edit[] {
  if (!splices.length) return [];
  const top = root.getRoot().root();
  const text = top.getRoot().source();
  const sorted = [...splices].sort((a, b) => a.start - b.start || a.end - b.end);
  for (let k = 1; k < sorted.length; k++) {
    const a = sorted[k - 1];
    const b = sorted[k];
    if (b.start < a.end) {
      const file = top.getRoot().relativeFilename() || "the text";
      throw new Error(`${file}:${lineOf(text, b.start)}: two ${what}s overlap; make them in separate stages (inStages)`);
    }
  }
  // Group splices by the node that holds them; widen to the outer node when holders nest.
  type Group = { node: SgNode; start: number; end: number; splices: Splice[] };
  const groups: Group[] = [];
  for (const splice of sorted) {
    const holder = holderOf(top, text, splice.start, splice.end);
    if (!holder) {
      throw new Error(`${top.getRoot().relativeFilename() || "the text"}:${lineOf(text, splice.start)}: the ${what} is outside the file's tree (leading or trailing whitespace)`);
    }
    const range = indexRangeIn(text, holder);
    groups.push({ node: holder, start: range.start, end: range.end, splices: [splice] });
  }
  // Merge groups whose holders overlap (one holds the other).
  groups.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: Group[] = [];
  for (const group of groups) {
    const last = merged[merged.length - 1];
    if (last && group.start < last.end) {
      last.splices.push(...group.splices);
      if (group.end > last.end) {
        // Partial overlap can't happen in a tree; take the common ancestor to be safe.
        const holder = holderOf(top, text, last.start, group.end) ?? top;
        const range = indexRangeIn(text, holder);
        last.node = holder;
        last.start = range.start;
        last.end = range.end;
      }
      continue;
    }
    if (last && group.start === last.end && group.start === group.end && last.splices.some((s) => s.end === group.start)) {
      // An insertion right where a replaced node ends: keep it with that node.
      last.splices.push(...group.splices);
      continue;
    }
    merged.push({ ...group, splices: [...group.splices] });
  }
  const edits: Edit[] = [];
  for (const group of merged) {
    let out = "";
    let at = group.start;
    for (const splice of group.splices.sort((a, b) => a.start - b.start || a.end - b.end)) {
      out += text.slice(at, splice.start) + splice.text;
      at = splice.end;
    }
    out += text.slice(at, group.end);
    edits.push(group.node.replace(out));
  }
  return edits;
}

function indexRangeIn(text: string, node: SgNode): { start: number; end: number } {
  const range = node.range();
  return { start: byteToIndex(text, range.start.index), end: byteToIndex(text, range.end.index) };
}

/** The deepest node of `top`'s tree whose range holds [start, end]. */
function holderOf(top: SgNode, text: string, start: number, end: number): SgNode | null {
  const own = indexRangeIn(text, top);
  if (start < own.start || end > own.end) return null;
  let node = top;
  for (;;) {
    let next: SgNode | null = null;
    for (const child of node.children()) {
      const r = indexRangeIn(text, child);
      // An insertion at a child's edge belongs to the parent, so it can't fall between two holders.
      if (r.start <= start && end <= r.end && !(start === end && (start === r.start || start === r.end))) {
        next = child;
        break;
      }
    }
    if (!next) return node;
    node = next;
  }
}

/** Edits for `root`'s file that turn its text into `next`. */
export function rewriteEdits(root: SgNode, next: string): Edit[] {
  const top = root.getRoot().root();
  const text = top.getRoot().source();
  if (text === next) return [];
  let start = 0;
  while (start < text.length && start < next.length && text[start] === next[start]) start++;
  let endOld = text.length;
  let endNew = next.length;
  while (endOld > start && endNew > start && text[endOld - 1] === next[endNew - 1]) {
    endOld--;
    endNew--;
  }
  return spliceEdits(top, [{ start, end: endOld, text: next.slice(start, endNew) }]);
}

/**
 * Edits made on nodes of a .vue file's blocks (its scripts and template
 * expressions), lifted to the file, together with template `splices`.
 * The edits must all come from blocks of one file.
 */
export function liftEdits(
  edits: ReadonlyArray<{ node: SgNode; edit: Edit }>,
  splices: readonly Splice[] = [],
  owner?: SgNode,
): Edit[] {
  const first = edits[0] ? blockOf(edits[0].node) : null;
  const root = first?.owner ?? owner;
  if (!root) return [];
  for (const { node } of edits) {
    const block = blockOf(node);
    if (!block || block.fileText !== first!.fileText || block.file !== first!.file) {
      throw new Error("liftEdits(): every edit must be made on a block of the same .vue file");
    }
  }
  return spliceEdits(root, [...blockSplices(edits), ...splices]);
}
