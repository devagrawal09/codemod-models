// Vuex 3 code to Vuex 4, file by file: read with the Vuex 3 model, write
// with the Vuex 4 model. Each rewrite runs as a stage on the text the stage
// before left (a .vue script edited twice can't take both edits at once),
// and the file gets one edit for the whole difference.

import { parse, type Edit, type SgNode } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";
import { vuex as vuex3 } from "@codemod-models/vuex-3";
import { lift, rewriteEdits, scriptRoots, sfcOf, vuex as vuex4 } from "@codemod-models/vuex-4";

/** Vuex 3's builds; Vuex 4 has other builds, and bundlers pick the right one from `vuex`. */
export const VUEX_3_BUILD = /^vuex\/dist\/vuex(\.esm|\.common|\.min|\.esm\.browser(\.min)?)?(\.m?js)?$/;
/** Vuex 3's logger plugin module; Vuex 4 exports createLogger from `vuex`. */
export const VUEX_3_LOGGER = /^vuex\/dist\/logger(\.js)?$/;
/** Vuex 3's type entry points that Vuex 4 still has, at `vuex`. */
const VUEX_TYPES = /^vuex\/types(\/index(\.d\.ts)?)?$/;

function languageOf(path: string): string {
  if (path.endsWith(".vue")) return "html";
  if (path.endsWith(".tsx")) return "tsx";
  if (/\.[mc]?ts$/.test(path)) return "typescript";
  return "javascript";
}

function isVue(root: SgNode): boolean {
  return root.is("document") || root.getRoot().relativeFilename().endsWith(".vue");
}

function programs(root: SgNode): SgNode[] {
  return isVue(root) ? scriptRoots(root) : [root];
}

function reparse(root: SgNode, text: string): SgNode {
  const path = root.getRoot().relativeFilename();
  return parse({ text, path, language: languageOf(path) }).root();
}

/** `findAll` over kinds, skipping kinds the node's grammar doesn't have (`type_identifier` in JavaScript). */
export function findKinds(node: SgNode, kinds: string[]): SgNode[] {
  const out: SgNode[] = [];
  for (const kind of kinds) {
    try {
      out.push(...node.findAll({ rule: { kind } }));
    } catch {
      // Not a kind of this grammar.
    }
  }
  return out.sort((a, b) => a.range().start.index - b.range().start.index);
}

function named(node: SgNode | null | undefined): SgNode[] {
  return node ? node.children().filter((c) => c.isNamed() && !c.is("comment")) : [];
}

function stringText(node: SgNode | null | undefined): string | null {
  if (!node?.is("string")) return null;
  return node.text().slice(1, -1);
}

function quoted(like: SgNode, text: string): string {
  const quote = like.text()[0] === "'" ? "'" : '"';
  return `${quote}${text}${quote}`;
}

/** The string a `require("x")` call is given, or null. */
function requireOf(node: SgNode | null | undefined): SgNode | null {
  if (!node?.is("call_expression") || node.field("function")?.text() !== "require") return null;
  const arg = named(node.field("arguments"))[0];
  return arg?.is("string") ? arg : null;
}

/** Every module specifier string in `program`: imports, re-exports, `require()` and `import()`. */
function moduleStrings(program: SgNode): SgNode[] {
  const out: SgNode[] = [];
  for (const statement of findKinds(program, ["import_statement", "export_statement"])) {
    const source = statement.field("source");
    if (source?.is("string")) out.push(source);
  }
  for (const call of program.findAll({ rule: { kind: "call_expression" } })) {
    const fn = call.field("function");
    if (fn?.text() !== "require" && !fn?.is("import")) continue;
    const arg = named(call.field("arguments"))[0];
    if (arg?.is("string")) out.push(arg);
  }
  return out;
}

// ---------------------------------------------------------------- stages

/** `vuex/dist/vuex.esm.js` and other Vuex 3 builds, and `vuex/types`, imported as `vuex`. */
export function migrateBuildImports(root: SgNode): CommitChange[] {
  const pairs: { node: SgNode; edit: Edit }[] = [];
  for (const program of programs(root)) {
    for (const source of moduleStrings(program)) {
      const text = stringText(source) ?? "";
      if (VUEX_3_BUILD.test(text) || VUEX_TYPES.test(text)) pairs.push({ node: source, edit: source.replace(quoted(source, "vuex")) });
    }
  }
  return lift(pairs);
}

/** `import createLogger from "vuex/dist/logger"` as `import { createLogger } from "vuex"` (and the `require()` form). */
export function migrateLoggerImports(root: SgNode): CommitChange[] {
  const pairs: { node: SgNode; edit: Edit }[] = [];
  for (const program of programs(root)) {
    for (const statement of named(program)) {
      if (statement.is("import_statement") && VUEX_3_LOGGER.test(stringText(statement.field("source")) ?? "")) {
        const clause = named(statement).find((c) => c.is("import_clause"));
        const local = named(clause).find((c) => c.is("identifier"))?.text();
        if (!local || named(clause).length !== 1) continue; // Reported by findManualSteps.
        const spec = local === "createLogger" ? "createLogger" : `createLogger as ${local}`;
        pairs.push({ node: statement, edit: replace(statement, `import { ${spec} } from ${quoted(statement.field("source")!, "vuex")};`) });
      }
      if (statement.is("lexical_declaration") || statement.is("variable_declaration")) {
        for (const decl of named(statement)) {
          const source = requireOf(decl.field("value"));
          if (!source || !VUEX_3_LOGGER.test(stringText(source) ?? "")) continue;
          const name = decl.field("name");
          if (!name?.is("identifier")) continue;
          const pattern = name.text() === "createLogger" ? "{ createLogger }" : `{ createLogger: ${name.text()} }`;
          pairs.push({ node: decl, edit: decl.replace(`${pattern} = require(${quoted(source, "vuex")})`) });
        }
      }
    }
  }
  return lift(pairs);
}

/** The first `new Vuex.Store(...)` in the file as `createStore(...)`, or [] when none is left. */
function migrateOneStore(root: SgNode): CommitChange[] {
  const store = vuex3({ checkVersion: false }).findStores(root)[0];
  return store ? vuex4({ checkVersion: false }).replaceStoreConstructor(store.node) : [];
}

/** Every `new Vuex.Store(...)` under `root` as `createStore(...)`. Each store is its own stage, so commit the result alone. */
export function migrateStores(root: SgNode): CommitChange[] {
  return inStages(root, [{ run: migrateOneStore, repeats: true }]);
}

/** `Vue.use(Vuex)` statements removed: Vuex 4 is installed per app, with `app.use(store)`. */
export function removeInstalls(root: SgNode): CommitChange[] {
  const pairs = vuex3({ checkVersion: false })
    .findInstalls(root)
    .filter((i) => i.statementNode)
    .map((i) => ({ node: i.statementNode!, edit: removeLines(i.statementNode!) }));
  return lift(pairs);
}

function byteToIndex(text: string, byte: number): number {
  let bytes = 0;
  let i = 0;
  while (i < text.length && bytes < byte) {
    const code = text.codePointAt(i)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    i += code > 0xffff ? 2 : 1;
  }
  return i;
}

function indexToByte(text: string, index: number): number {
  let bytes = 0;
  for (let i = 0; i < index; ) {
    const code = text.codePointAt(i)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    i += code > 0xffff ? 2 : 1;
  }
  return bytes;
}

/**
 * Removes a statement with its line when it has the line to itself, and
 * one blank line after it when it sat between a blank line (or the top of
 * the file) and a blank line, so no gap is left twice as wide.
 */
export function removeLines(node: SgNode): Edit {
  const text = node.getRoot().source();
  const range = node.range();
  let start = byteToIndex(text, range.start.index);
  let end = byteToIndex(text, range.end.index);
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  const after = /^[ \t]*(\r?\n|$)/.exec(text.slice(end));
  if (/^[ \t]*$/.test(text.slice(lineStart, start)) && after) {
    start = lineStart;
    end += after[0].length;
    const before = text.slice(0, start);
    const blankBefore = before === "" || /\n[ \t]*\r?\n$/.test(before) || /^[ \t]*\r?\n?$/.test(before);
    const blankAfter = /^[ \t]*\r?\n/.exec(text.slice(end));
    if (blankBefore && blankAfter) end += blankAfter[0].length;
  }
  return { ...node.replace(""), startPos: indexToByte(text, start), endPos: indexToByte(text, end), insertedText: "" };
}

/**
 * Imports of `names` (the Vuex default or namespace binding, the receiver
 * of a removed `Vue.use(Vuex)`) that nothing uses any more.
 */
export function removeUnusedImports(root: SgNode, names: readonly string[] = []): CommitChange[] {
  const pairs: { node: SgNode; edit: Edit }[] = [];
  const template = isVue(root) ? templateText(root) : "";
  for (const program of programs(root)) {
    for (const statement of named(program)) {
      if (statement.is("import_statement")) {
        const clause = named(statement).find((c) => c.is("import_clause"));
        const parts = named(clause);
        const whole = parts.filter((p) => p.is("identifier") || p.is("namespace_import"));
        for (const part of whole) {
          const local = part.is("identifier") ? part.text() : named(part)[0]?.text();
          if (!local) continue;
          if (!names.includes(local)) continue;
          if (isUsed(program, local, template)) continue;
          const rest = parts.filter((p) => p !== part && p.text() !== part.text());
          if (rest.length) {
            pairs.push({ node: statement, edit: replace(statement, `import ${rest.map((p) => p.text()).join(", ")} from ${statement.field("source")!.text()};`) });
            break;
          }
          // A `vuex` import added below (createStore) takes the removed import's place.
          const added = stringText(statement.field("source")) === "vuex" ? laterNamedImport(program, statement) : null;
          if (added) {
            pairs.push({ node: statement, edit: replace(statement, added.text()) }, { node: added, edit: removeLines(added) });
          } else pairs.push({ node: statement, edit: removeLines(statement) });
          break;
        }
      }
      if (statement.is("lexical_declaration") || statement.is("variable_declaration")) {
        const decls = named(statement).filter((d) => d.is("variable_declarator"));
        if (decls.length !== 1) continue;
        const source = requireOf(decls[0].field("value"));
        const name = decls[0].field("name");
        if (!source || !name?.is("identifier")) continue;
        if (!names.includes(name.text())) continue;
        if (!isUsed(program, name.text(), template)) pairs.push({ node: statement, edit: removeLines(statement) });
      }
    }
  }
  return lift(pairs);
}

/** An import of named bindings only from `vuex` after `statement`, or null. */
function laterNamedImport(program: SgNode, statement: SgNode): SgNode | null {
  for (const other of named(program)) {
    if (!other.is("import_statement") || other.range().start.index <= statement.range().start.index) continue;
    if (stringText(other.field("source")) !== "vuex") continue;
    const parts = named(named(other).find((c) => c.is("import_clause")));
    if (parts.length === 1 && parts[0].is("named_imports")) return other;
  }
  return null;
}

/** Local names of `program`'s default, namespace and `require()` bindings of Vuex 3 itself. */
function vuexBindings(program: SgNode): string[] {
  const out: string[] = [];
  for (const statement of named(program)) {
    if (statement.is("import_statement")) {
      const source = stringText(statement.field("source")) ?? "";
      if (source !== "vuex" && !VUEX_3_BUILD.test(source)) continue;
      for (const part of named(named(statement).find((c) => c.is("import_clause")))) {
        if (part.is("identifier")) out.push(part.text());
        if (part.is("namespace_import") && named(part)[0]) out.push(named(part)[0].text());
      }
    }
    if (statement.is("lexical_declaration") || statement.is("variable_declaration")) {
      for (const decl of named(statement)) {
        const source = stringText(requireOf(decl.field("value")));
        if ((source === "vuex" || VUEX_3_BUILD.test(source ?? "")) && decl.field("name")?.is("identifier")) out.push(decl.field("name")!.text());
      }
    }
  }
  return out;
}

function templateText(root: SgNode): string {
  const sfc = sfcOf(root);
  return sfc.template ? sfc.text.slice(sfc.template.start, sfc.template.end) : "";
}

/** Whether `name` is used in `program` outside import statements (or in the template). */
function isUsed(program: SgNode, name: string, template: string): boolean {
  if (template && new RegExp(`(^|[^\\w$.])${name.replace(/\$/g, "\\$")}([^\\w$]|$)`).test(template)) return true;
  for (const id of findKinds(program, ["identifier", "type_identifier", "shorthand_property_identifier"])) {
    if (id.text() !== name) continue;
    if (id.ancestors().some((a) => a.is("import_statement"))) continue;
    const decl = id.ancestors().find((a) => a.is("variable_declarator"));
    if (decl && decl.field("name")?.text() === name && requireOf(decl.field("value"))) continue;
    return true;
  }
  return false;
}

// ---------------------------------------------------------------- the whole file

interface Stage {
  run: (root: SgNode, state: { names: string[] }) => CommitChange[];
  /** Run again on its own result until it changes nothing. */
  repeats?: boolean;
}

/** The first change, or the first two when they are an import moved into a removed one's place (one replace, one removal). */
function firstGroup(changes: CommitChange[]): CommitChange[] {
  return changes.length > 1 && (changes[0] as Edit).insertedText !== "" && (changes[1] as Edit).insertedText === "" ? changes.slice(0, 2) : changes.slice(0, 1);
}

/** Runs `stages` one after another on the text each leaves; `repeat`ed stages run until they change nothing. Returns one edit for the whole difference. */
function inStages(root: SgNode, stages: Stage[]): CommitChange[] {
  const original = root.getRoot().source();
  let current = root;
  const state = { names: [] as string[] };
  for (const stage of stages) {
    for (let round = 0; round < 50; round++) {
      const changes = stage.run(current, state);
      if (!changes.length) break;
      const next = current.commitEdits(changes as Edit[]);
      if (next === current.getRoot().source()) break;
      current = reparse(root, next);
      if (!stage.repeats) break;
    }
  }
  const final = current.getRoot().source();
  return final === original ? [] : rewriteEdits(root, final);
}

/**
 * Every rewrite for `root`'s file, as one edit: Vuex 3 builds and the
 * logger imported from `vuex`, `new Vuex.Store()` as `createStore()`,
 * `Vue.use(Vuex)` removed, and the imports that leaves unused.
 */
export function migrateFile(root: SgNode): CommitChange[] {
  return inStages(root, [
    {
      run: (r, state) => {
        // The whole-Vuex bindings in use now: if the rewrites leave one unused, its import goes.
        state.names = programs(r).flatMap((p) => vuexBindings(p).filter((name) => isUsed(p, name, "")));
        return [];
      },
    },
    { run: migrateBuildImports },
    { run: migrateLoggerImports },
    { run: migrateOneStore, repeats: true },
    {
      run: (r, state) => {
        state.names.push(
          ...vuex3({ checkVersion: false })
            .findInstalls(r)
            .filter((i) => i.statementNode && i.receiverNode.is("identifier"))
            .map((i) => i.receiverNode.text()),
        );
        return removeInstalls(r).slice(0, 1);
      },
      repeats: true,
    },
    { run: (r, state) => firstGroup(removeUnusedImports(r, state.names)), repeats: true },
  ]);
}
