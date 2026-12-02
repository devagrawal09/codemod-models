import type { Edit, SgNode } from "codemod/ast-grep";
import { ensureImport } from "codemod/ast-edit";
import { vue } from "@codemod-models/vue-2";

/** The Vue 2 model, without version checks: the workflow checks versions per package, and rules read text mid-migration. */
export function model() {
  return vue({ checkVersion: false });
}

export type Vue2 = ReturnType<typeof vue>;

/** Something the migration leaves for a person. */
export interface ManualStep {
  path: string;
  line: number;
  /** The API or pattern: `$on`, `functional`, `Vue.use outside the app file`. */
  api: string;
  reason: string;
}

/** A component whose `v-model` moved to `modelValue`: the prop and event it used in Vue 2. */
export interface MovedModel {
  prop: string;
  event: string;
}

export interface MigrateOptions {
  /** .vue files (relative paths) whose component's v-model moved to `modelValue`, so their parents' explicit bindings follow. */
  models?: Record<string, MovedModel>;
}

export interface RuleContext {
  path: string;
  m: Vue2;
  options: MigrateOptions;
  /** Leave a step for a person. */
  manual(where: SgNode | number, api: string, reason: string): void;
}

export interface Rule {
  name: string;
  /** Which files the rule reads: .vue files only, or every script. */
  files: "vue" | "all";
  run(root: SgNode, ctx: RuleContext): Edit[];
}

export function languageOf(path: string): string {
  if (path.endsWith(".vue")) return "html";
  if (path.endsWith(".tsx")) return "tsx";
  if (/\.[mc]?ts$/.test(path)) return "typescript";
  return "javascript";
}

/** The 1-based line of a node in its file (a .vue file's line for a node of one of its blocks). */
export function lineOf(m: Vue2, node: SgNode): number {
  const found = /:(\d+)$/.exec(m.at(node));
  return found ? Number(found[1]) : 0;
}

/** A string literal with `text` in, quoted like `like` (a string node), so a template attribute's quotes still hold. */
export function requote(like: SgNode, text: string): string {
  const q = like.text()[0];
  return q === "'" || q === "`" ? `${q}${text}${q}` : quote(text);
}

export function quote(text: string): string {
  return JSON.stringify(text);
}

export function isIdentifierName(text: string): boolean {
  return /^[A-Za-z_$][\w$]*$/.test(text);
}

/** `this` or a `const vm = this` alias: the object of an instance member. */
export function isInstance(node: SgNode | null): boolean {
  return !!node && (node.is("this") || node.is("identifier"));
}

/**
 * `ensureImport` from "vue", without the alias it picks when the name only
 * appears as a property (`Vue.nextTick` makes it import `nextTick as
 * nextTick2`): the property is about to be rewritten, so the name is free
 * unless something in the file declares or reads it (other than the
 * identifiers `rewritten` says the caller replaces).
 */
export function importFromVue(node: SgNode, name: string, rewritten: (id: SgNode) => boolean = () => false): { name: string; edit: Edit | null } {
  const result = ensureImport(node, { from: "vue", name });
  if (result.name === name || !result.edit) return result;
  const taken = node.getRoot().root().findAll({ rule: { kind: "identifier" } }).some((id) => id.text() === name && !rewritten(id));
  if (taken) return result;
  const edit = { ...result.edit, insertedText: result.edit.insertedText.replace(`${name} as ${result.name}`, name) };
  return { name, edit };
}

/**
 * Removes a statement with the line break after it, so no blank line is left
 * where it stood (nor two blank lines where it stood between two).
 */
export function removeStatement(statement: SgNode): Edit {
  const text = statement.getRoot().root().text();
  const { start, end } = statement.range();
  const from = indexOfByte(text, start.index);
  const to = indexOfByte(text, end.index);
  let extra = 0;
  while (text[to + extra] === " " || text[to + extra] === "\t") extra++;
  if (text[to + extra] !== "\n") return { startPos: start.index, endPos: end.index, insertedText: "" };
  extra++;
  const lineStart = text.lastIndexOf("\n", from - 1);
  const blankBefore = /^[ \t]*$/.test(text.slice(lineStart + 1, from)) && (lineStart < 0 || /\n[ \t]*$/.test(text.slice(0, lineStart)));
  if (blankBefore && text[to + extra] === "\n") extra++;
  return { startPos: start.index, endPos: end.index + extra, insertedText: "" };
}

/** The string index of a UTF-8 byte offset (node ranges count bytes). */
function indexOfByte(text: string, byte: number): number {
  let bytes = 0;
  let i = 0;
  while (i < text.length && bytes < byte) {
    const code = text.codePointAt(i)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    i += code > 0xffff ? 2 : 1;
  }
  return i;
}
