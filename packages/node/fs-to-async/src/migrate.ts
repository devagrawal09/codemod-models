import { parse } from "codemod/ast-grep";
import type { Edit, SgNode, SgRoot } from "codemod/ast-grep";
import { code, ensureImport, freshName, remove, replace } from "codemod/ast-edit";
import { files } from "codemod/files";
import { callGraph, dataflow, publicSpecifiers, symbols, types } from "codemod/semantic";
import type { AnalysisLanguage } from "codemod/semantic";
import { commitChanges } from "codemod/workflow";
import { classify, isFsModule } from "./table.ts";

export type Language = "typescript" | "tsx" | "javascript" | "jsx";

/** Why a sync call was left sync (or, for `no-callers` and `left-on-purpose`, a note on one that was not). */
export type Reason =
  | "no-twin"
  | "fd-handle"
  | "callback"
  | "constructor"
  | "jsx"
  | "getter"
  | "setter"
  | "generator"
  | "class-field"
  | "param-default"
  | "decorator"
  | "public-export"
  | "cjs-top-level"
  | "would-float"
  | "unresolved-call"
  | "computed-method"
  | "no-callers"
  | "other-language"
  | "left-on-purpose"
  | "cant-edit-modifiers"
  | "return-type"
  | "edit-failed";

export interface ReportLine {
  /** Path relative to the target. */
  file: string;
  /** 1-based. */
  line: number;
  /** The call (or function) the line is about. */
  call: string;
  reason: Reason;
  /** `left`: the code stays as it was. `converted`: it changed, and this is a note. */
  action: "left" | "converted";
  /** Where the walk stopped, for a call left because of a caller. */
  detail?: string;
}

export interface LanguageReport {
  language: Language;
  files: number;
  /** Sync `node:fs` calls (and computed `fs[...]` uses) found. */
  found: number;
  /** Sync calls rewritten to `fs.promises`. */
  converted: number;
  functionsMadeAsync: number;
  sitesAwaited: number;
  byReason: Partial<Record<Reason, number>>;
  reported: ReportLine[];
}

export interface Options {
  /** Path prefixes (relative to the target) to skip, besides `node_modules/`. */
  exclude?: readonly string[];
}

const LANGUAGE_FILES: Record<Language, RegExp> = {
  typescript: /\.(ts|mts|cts)$/,
  tsx: /\.tsx$/,
  javascript: /\.(js|mjs|cjs)$/,
  jsx: /\.jsx$/,
};

const FN_KINDS = new Set([
  "function_declaration",
  "function_expression",
  "function",
  "arrow_function",
  "method_definition",
  "generator_function_declaration",
  "generator_function",
]);

const METHOD_MODIFIERS = new Set([
  "decorator",
  "accessibility_modifier",
  "override_modifier",
  "static",
  "readonly",
  "abstract",
]);

/** Where a node sits: a function, module top level, or a spot that cannot hold `await`. */
type Scope =
  | { kind: "fn"; fn: SgNode }
  | { kind: "top" }
  | { kind: "stop"; reason: "param-default" | "decorator" | "class-field"; node: SgNode };

interface Root {
  path: string;
  root: SgRoot;
  esm: boolean;
}

interface FsCall {
  call: SgNode;
  file: Root;
  name: string;
  twin: string;
  /** The callee node to replace, and what with (the local name is filled in at edit time for named imports). */
  callee: SgNode;
  binding: NamedBinding | null;
  scope: Scope;
}

interface NamedBinding {
  local: SgNode;
  imported: string;
  specifier: string;
  /** The `import_specifier` (or destructuring property) to drop once nothing uses it. */
  declaration: SgNode;
  statement: SgNode;
  require: boolean;
  refs: SgNode[];
}

interface Block {
  reason: Reason;
  detail: string;
}

interface FnState {
  key: string;
  fn: SgNode;
  file: Root;
  label: string;
  alreadyAsync: boolean;
  /** Functions that must become async for this one to (its callers). */
  deps: Set<string>;
  /** Call sites of this function to await if it becomes async. */
  sites: SgNode[];
  block: Block | null;
  note: Block | null;
}

/**
 * Plan and make the sync-to-async rewrite for one language, and report what
 * it left. Call it inside one step per language; it commits one change set
 * per file and returns the step's report.
 */
export function migrate(language: Language, options: Options = {}): LanguageReport {
  const lang = language as AnalysisLanguage;
  // Importing `types` turns the TypeScript checker on for the step; calling
  // it here keeps the import, so method calls resolve by receiver type.
  try {
    types(lang);
  } catch {
    // Without the checker, callGraph still resolves calls by value.
  }
  const cg = callGraph(lang);
  const df = dataflow(lang);
  const sy = symbols(lang);
  const exclude = ["node_modules/", ...(options.exclude ?? [])];

  const report: LanguageReport = {
    language,
    files: 0,
    found: 0,
    converted: 0,
    functionsMadeAsync: 0,
    sitesAwaited: 0,
    byReason: Object.create(null) as LanguageReport["byReason"],
    reported: [],
  };
  const reported = new Set<string>();
  const note = (node: SgNode, reason: Reason, action: ReportLine["action"], detail?: string, text?: string) => {
    const file = relPath(node);
    const line = node.range().start.line + 1;
    const call = text ?? oneLine(node.text());
    const id = `${file}:${line}:${call}:${reason}`;
    if (reported.has(id)) return;
    reported.add(id);
    report.reported.push(detail ? { file, line, call, reason, action, detail } : { file, line, call, reason, action });
    count(report.byReason, reason);
  };

  // ---- 1. Find ----------------------------------------------------------

  const allPaths = files
    .list("**/*")
    .filter((path) => !exclude.some((prefix) => path.startsWith(prefix) || path.includes(`/${prefix}`)));
  const paths = allPaths.filter((path) => LANGUAGE_FILES[language].test(path) && !path.endsWith(".d.ts"));
  const roots = new Map<string, Root>();
  const rootFor = (path: string): Root => {
    let found = roots.get(path);
    if (!found) {
      const text = files.read(path);
      const root = parse({ path, text, language });
      found = { path, root, esm: isEsm(path, root) };
      roots.set(path, found);
    }
    return found;
  };
  /** The same node in this step's parse of its file, so every edit to a file comes from one tree. */
  const own = (node: SgNode): SgNode => {
    const file = rootFor(relPath(node));
    return file.root.nodeByKey(node.key()) ?? node;
  };

  const calls: FsCall[] = [];
  const namedBindings: NamedBinding[] = [];
  for (const path of paths) {
    const text = files.read(path);
    if (!/\bfs\b|node:fs|Sync\b/.test(text)) continue;
    const file = rootFor(path);
    const top = file.root.root();
    const bindings = fsBindings(top);
    if (!bindings.namespaces.length && !bindings.named.length && !bindings.inline.length) continue;
    report.files++;

    const onMember = (member: SgNode, prop: string, receiverText: string) => {
      if (!prop.endsWith("Sync")) return;
      report.found++;
      const parent = member.parent();
      const isCall = parent?.kind() === "call_expression" && parent.field("function")?.equals(member);
      const outer = parent?.kind() === "member_expression" ? parent : null;
      if (outer && prop === "realpathSync") {
        note(outer.parent() ?? outer, "no-twin", "left", "realpathSync.native has no promise twin");
        return;
      }
      if (!isCall || !parent) {
        note(member, "computed-method", "left", `${receiverText}.${prop} is used as a value; which call runs cannot be proven`);
        return;
      }
      const kind = classify(prop);
      if ("reason" in kind) {
        note(parent, kind.reason, "left");
        return;
      }
      const property = member.field("property");
      if (!property) return;
      calls.push({ call: parent, file, name: prop, twin: kind.twin, callee: property, binding: null, scope: scopeOf(parent, file) });
    };

    for (const ns of bindings.namespaces) {
      for (const { node: ref } of sy.references.get(ns) ?? []) {
        if (!relPath(ref) || relPath(ref) !== path) continue;
        const parent = ref.parent();
        if (!parent) continue;
        if (parent.kind() === "member_expression" && parent.field("object")?.equals(ref)) {
          onMember(own(parent), parent.field("property")?.text() ?? "", ns.text());
        } else if (parent.kind() === "subscript_expression" && parent.field("object")?.equals(ref)) {
          report.found++;
          note(parent.parent() ?? parent, "computed-method", "left", `${parent.text()}: computed member, cannot prove which method`);
        }
      }
    }
    for (const req of bindings.inline) {
      const member = req.parent();
      if (member?.kind() === "member_expression") onMember(member, member.field("property")?.text() ?? "", req.text());
    }
    for (const named of bindings.named) {
      namedBindings.push(named);
      if (!named.imported.endsWith("Sync")) continue;
      for (const { node } of sy.references.get(named.local) ?? []) {
        if (relPath(node) !== path) continue;
        const ref = own(node);
        if (named.statement.contains(ref)) continue;
        named.refs.push(ref);
        report.found++;
        const parent = ref.parent();
        const isCall = parent?.kind() === "call_expression" && parent.field("function")?.equals(ref);
        if (!isCall || !parent) {
          note(ref, "computed-method", "left", `${ref.text()} is used as a value; which call runs cannot be proven`);
          continue;
        }
        const kind = classify(named.imported);
        if ("reason" in kind) {
          note(parent, kind.reason, "left");
          continue;
        }
        calls.push({ call: parent, file, name: named.imported, twin: kind.twin, callee: ref, binding: named, scope: scopeOf(parent, file) });
      }
    }
  }

  // `void readFileSync(p)` floats on purpose: leave it.
  const live = calls.filter((c) => {
    if (consumption(c.call, df) === "void") {
      note(c.call, "left-on-purpose", "left", "void: the result is dropped on purpose");
      return false;
    }
    return true;
  });

  // ---- 2. Plan the walk ---------------------------------------------------

  const fns = new Map<string, FnState>();
  const queue: FnState[] = [];
  const stateOf = (fn: SgNode): FnState => {
    const key = fn.key();
    let state = fns.get(key);
    if (!state) {
      const file = rootFor(relPath(fn));
      const node = own(fn);
      state = {
        key,
        fn: node,
        file,
        label: functionLabel(node),
        alreadyAsync: isAsync(node),
        deps: new Set(),
        sites: [],
        block: null,
        note: null,
      };
      fns.set(key, state);
      queue.push(state);
    }
    return state;
  };
  /** Blocks from spots outside any function (top level, class fields, defaults), by site key. */
  const siteBlocks = new Map<string, Block>();
  const scopeBlock = (scope: Scope, at: SgNode, file: Root): Block | null => {
    if (scope.kind === "stop") return { reason: scope.reason, detail: `${where(at)}: await is not allowed in a ${scope.reason.replace("-", " ")}` };
    if (scope.kind === "top" && !file.esm) return { reason: "cjs-top-level", detail: `${where(at)}: CommonJS top level cannot await` };
    return null;
  };

  for (const c of live) {
    const block = scopeBlock(c.scope, c.call, c.file);
    if (block) siteBlocks.set(c.call.key(), block);
    else if (c.scope.kind === "fn") stateOf(c.scope.fn);
  }

  const libraryCache = new Map<string, boolean>();
  while (queue.length) {
    const state = queue.shift()!;
    if (state.alreadyAsync) continue;
    const fn = state.fn;
    const own_block = functionBlock(fn);
    if (own_block) {
      state.block = { reason: own_block.reason, detail: `${where(fn)}: ${state.label} ${own_block.detail}` };
      continue;
    }
    const exported = isExported(fn, sy);
    if (exported && isPublic(state.file, libraryCache)) {
      state.block = { reason: "public-export", detail: `${where(fn)}: ${state.label} is exported from the package's public API` };
      continue;
    }
    const callers = cg.callers.get(fn) ?? [];
    if (!callers.length) {
      if (exported) {
        state.block = { reason: "no-callers", detail: `${where(fn)}: ${state.label} is exported with no callers in the repo; it may be called dynamically` };
        continue;
      }
      // Only a plain local function is safe to change with no callers: a
      // method or a property value (a hook, a provider's method) is called
      // by code the call graph doesn't see, which would not await it.
      if (!isPlainLocal(fn)) {
        state.block = { reason: "no-callers", detail: `${where(fn)}: ${state.label} is a method or property value with no resolved callers; whatever calls it would not await it` };
        continue;
      }
      state.note = { reason: "no-callers", detail: `${where(fn)}: ${state.label} has no resolved callers` };
    }
    const unresolved = unresolvedUse(fn, callers.map((e) => e.site), sy);
    if (unresolved) {
      state.block = { reason: "unresolved-call", detail: `${where(unresolved)}: ${state.label} is used as a value (${oneLine(unresolved.parent()?.text() ?? unresolved.text())}); its calls cannot be proven` };
      continue;
    }
    const foreign = exported ? otherLanguageImporter(state.file, fn, language, allPaths, sy) : null;
    if (foreign) {
      state.block = { reason: "other-language", detail: `${foreign} imports ${state.label}, and the ${language} call graph does not see it` };
      continue;
    }
    for (const edge of callers) {
      if (edge.via === "callback" || edge.via === "constructor" || edge.via === "jsx") {
        state.block = { reason: edge.via, detail: `${where(edge.site)}: ${state.label} is called as a ${edge.via === "callback" ? "callback" : edge.via}` };
        break;
      }
      const site = own(edge.site);
      const siteFile = rootFor(relPath(site));
      const scope = scopeOf(site, siteFile);
      const block = scopeBlock(scope, site, siteFile);
      if (block) {
        state.block = block;
        break;
      }
      state.sites.push(site);
      if (scope.kind === "fn") {
        const caller = stateOf(scope.fn);
        state.deps.add(caller.key);
      }
    }
  }

  // Blocked flows down: a function whose caller can't become async can't either.
  for (let changed = true; changed; ) {
    changed = false;
    for (const state of fns.values()) {
      if (state.block || state.alreadyAsync) continue;
      for (const dep of state.deps) {
        const caller = fns.get(dep);
        if (caller?.block) {
          state.block = caller.block;
          changed = true;
          break;
        }
      }
    }
  }

  // ---- 3. Float check -----------------------------------------------------

  const canAwaitIn = (scope: Scope, file: Root): Block | null => {
    if (scope.kind === "top") return file.esm ? null : { reason: "cjs-top-level", detail: "CommonJS top level" };
    if (scope.kind === "stop") return { reason: scope.reason, detail: scope.reason };
    const state = fns.get(scope.fn.key());
    return state?.block ?? null;
  };

  const converting: FsCall[] = [];
  for (const c of live) {
    const block = siteBlocks.get(c.call.key()) ?? canAwaitIn(c.scope, c.file);
    if (block) note(c.call, block.reason, "left", block.detail);
    else converting.push(c);
  }
  // Only functions on a path up from a converted call become async: a caller
  // reached on the walk is not needed when everything under it was blocked.
  const needed = new Set<string>();
  const up: string[] = [];
  for (const c of converting) if (c.scope.kind === "fn") up.push(c.scope.fn.key());
  while (up.length) {
    const key = up.pop()!;
    const state = fns.get(key);
    if (!state || state.block || needed.has(key)) continue;
    needed.add(key);
    if (!state.alreadyAsync) up.push(...state.deps);
  }
  const making = [...fns.values()].filter((s) => needed.has(s.key) && !s.alreadyAsync);
  for (const s of making) if (s.note) note(s.fn, s.note.reason, "converted", s.note.detail, s.label);

  // ---- 4. Edit ------------------------------------------------------------

  const edits = new Map<string, Edit[]>();
  const add = (node: SgNode, edit: Edit | null) => {
    if (!edit) return;
    const path = relPath(node);
    const list = edits.get(path) ?? [];
    list.push(edit);
    edits.set(path, list);
  };
  const awaited = new Set<string>();
  const awaitSite = (site: SgNode, file: Root): boolean => {
    if (awaited.has(site.key())) return true;
    const how = consumption(site, df);
    if (how === "awaited" || how === "consumed") return true;
    if (how === "void") {
      note(site, "left-on-purpose", "converted", "void: the promise is dropped on purpose");
      return true;
    }
    const block = canAwaitIn(scopeOf(site, file), file);
    if (block) {
      const via = (df.uses.get(site) ?? [])[0]?.via ?? "expression";
      note(site, "would-float", "left", `the promise would float (via ${via}) at ${where(site)}`);
      return false;
    }
    awaited.add(site.key());
    add(site, replace(site, code`await ${site}`));
    report.sitesAwaited++;
    return true;
  };

  // Sync imports nothing will use any more: drop the specifier, or the whole
  // statement. A dropped statement becomes the node:fs/promises import, so
  // the two edits don't overlap.
  const convertedCalls = new Set(converting.map((c) => c.call.key()));
  const dropped = new Map<string, { statement: SgNode; specs: SgNode[] }>();
  for (const named of namedBindings) {
    if (!named.imported.endsWith("Sync") || named.require || !named.refs.length) continue;
    const allConverted = named.refs.every((ref) => {
      const call = ref.parent();
      return call ? convertedCalls.has(call.key()) : false;
    });
    if (!allConverted) continue;
    const entry = dropped.get(named.statement.key()) ?? { statement: named.statement, specs: [] };
    entry.specs.push(named.declaration);
    dropped.set(named.statement.key(), entry);
  }
  /** Statements replaced by a node:fs/promises import, by file and module: the names it imports. */
  const replacing = new Map<string, { statement: SgNode; from: string; names: Map<string, string> }>();
  for (const { statement, specs } of dropped.values()) {
    const all = statement.findAll({ rule: { kind: "import_specifier" } });
    const clause = statement.find({ rule: { kind: "import_clause" } });
    const otherBindings = clause?.children().filter((c) => c.kind() === "identifier" || c.kind() === "namespace_import") ?? [];
    if (all.length !== specs.length || otherBindings.length) {
      for (const spec of specs) add(spec, remove(spec));
      continue;
    }
    const specifier = stringValue(statement.field("source")) ?? "fs";
    const from = specifier.startsWith("node:") ? "node:fs/promises" : "fs/promises";
    const id = `${relPath(statement)}\0${from}`;
    if (replacing.has(id) || importsFrom(statement.getRoot().root(), from)) add(statement, remove(statement));
    else replacing.set(id, { statement, from, names: new Map() });
  }

  // Imports from node:fs/promises, one per file and name.
  const promiseNames = new Map<string, string>();
  for (const c of converting) {
    const path = c.file.path;
    if (c.binding && !c.binding.require) {
      const from = c.binding.specifier.startsWith("node:") ? "node:fs/promises" : "fs/promises";
      const id = `${path}\0${from}\0${c.twin}`;
      let local = promiseNames.get(id);
      if (!local) {
        const swap = replacing.get(`${path}\0${from}`);
        if (swap) {
          const taken = new Set(swap.names.values());
          let candidate = freshName(c.file.root.root(), c.twin);
          for (let n = 2; taken.has(candidate); n++) candidate = freshName(c.file.root.root(), `${c.twin}${n}`);
          local = candidate;
          swap.names.set(c.twin, local);
        } else {
          const imported = ensureImport(c.file.root.root(), { from, name: c.twin });
          local = imported.name;
          add(c.call, imported.edit);
        }
        promiseNames.set(id, local);
      }
      add(c.call, c.callee.replace(local));
    } else if (c.binding) {
      add(c.call, c.callee.replace(`require(${JSON.stringify(c.binding.specifier)}).promises.${c.twin}`));
    } else {
      add(c.call, c.callee.replace(`promises.${c.twin}`));
    }
    awaitSite(c.call, c.file);
    report.converted++;
  }
  for (const s of making) {
    add(s.fn, asyncEdit(s.fn));
    add(s.fn, returnTypeEdit(s.fn));
    report.functionsMadeAsync++;
    for (const site of s.sites) awaitSite(site, rootFor(relPath(site)));
  }

  for (const { statement, from, names } of replacing.values()) {
    const list = [...names].map(([twin, local]) => (twin === local ? twin : `${twin} as ${local}`));
    add(statement, statement.replace(`import { ${list.join(", ")} } from ${JSON.stringify(from)};`));
  }

  // One commit for the whole language: a callee made async in one file and
  // its awaiting caller in another land together or not at all.
  const all = [...edits.values()].flat();
  if (all.length) {
    try {
      commitChanges(all);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      report.converted = 0;
      report.functionsMadeAsync = 0;
      report.sitesAwaited = 0;
      report.reported.push({ file: [...edits.keys()].join(", "), line: 0, call: "(all edits)", reason: "edit-failed", action: "left", detail: message });
      count(report.byReason, "edit-failed");
    }
  }

  report.reported.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.reason.localeCompare(b.reason));
  return report;
}

// ---- Helpers ----------------------------------------------------------------

/** Count a reason. Own keys only: "constructor" is a reason, and also on Object.prototype. */
export function count(byReason: Partial<Record<Reason, number>>, reason: Reason, by = 1): void {
  byReason[reason] = (Object.prototype.hasOwnProperty.call(byReason, reason) ? byReason[reason]! : 0) + by;
}

/** The file already imports from `from` (ensureImport merges into that statement). */
function importsFrom(top: SgNode, from: string): boolean {
  return top.findAll({ rule: { kind: "import_statement" } }).some((s) => stringValue(s.field("source")) === from);
}

function relPath(node: SgNode): string {
  return node.getRoot().relativeFilename();
}

function where(node: SgNode): string {
  return `${relPath(node)}:${node.range().start.line + 1}`;
}

function oneLine(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > 80 ? `${flat.slice(0, 77)}...` : flat;
}

function stringValue(node: SgNode | null | undefined): string | null {
  if (!node || node.kind() !== "string") return null;
  return node.text().slice(1, -1);
}

/** `require("fs")` / `require("node:fs")`. */
function isFsRequire(node: SgNode | null | undefined): boolean {
  if (!node || node.kind() !== "call_expression") return false;
  if (node.field("function")?.text() !== "require") return false;
  const args = node.field("arguments")?.children().filter((c) => c.isNamed()) ?? [];
  const spec = stringValue(args[0]);
  return args.length === 1 && spec !== null && isFsModule(spec);
}

interface Bindings {
  /** `fs` in `import fs`, `import * as fs`, `const fs = require("fs")`. */
  namespaces: SgNode[];
  named: NamedBinding[];
  /** `require("fs")` used directly as a receiver. */
  inline: SgNode[];
}

function fsBindings(top: SgNode): Bindings {
  const out: Bindings = { namespaces: [], named: [], inline: [] };
  for (const statement of top.findAll({ rule: { kind: "import_statement" } })) {
    const specifier = stringValue(statement.field("source"));
    if (!specifier || !isFsModule(specifier)) continue;
    if (statement.children().some((c) => c.text() === "type")) continue;
    const clause = statement.find({ rule: { kind: "import_clause" } });
    if (!clause) continue;
    for (const child of clause.children()) {
      if (child.kind() === "identifier") out.namespaces.push(child);
      else if (child.kind() === "namespace_import") {
        const id = child.find({ rule: { kind: "identifier" } });
        if (id) out.namespaces.push(id);
      } else if (child.kind() === "named_imports") {
        for (const spec of child.findAll({ rule: { kind: "import_specifier" } })) {
          if (spec.children().some((c) => c.text() === "type")) continue;
          const name = spec.field("name");
          const local = spec.field("alias") ?? name;
          if (!name || !local) continue;
          out.named.push({ local, imported: name.text(), specifier, declaration: spec, statement, require: false, refs: [] });
        }
      }
    }
  }
  for (const req of top.findAll({ rule: { kind: "call_expression", pattern: "require($S)" } })) {
    if (!isFsRequire(req)) continue;
    const specifier = stringValue(req.field("arguments")?.children().find((c) => c.isNamed()))!;
    const parent = req.parent();
    if (parent?.kind() === "variable_declarator" && parent.field("value")?.equals(req)) {
      const name = parent.field("name");
      const statement = parent.parent() ?? parent;
      if (name?.kind() === "identifier") out.namespaces.push(name);
      else if (name?.kind() === "object_pattern") {
        for (const prop of name.children()) {
          if (prop.kind() === "shorthand_property_identifier_pattern") {
            out.named.push({ local: prop, imported: prop.text(), specifier, declaration: prop, statement, require: true, refs: [] });
          } else if (prop.kind() === "pair_pattern") {
            const key = prop.field("key");
            const value = prop.field("value");
            if (key && value?.kind() === "identifier") {
              out.named.push({ local: value, imported: key.text(), specifier, declaration: prop, statement, require: true, refs: [] });
            }
          }
        }
      }
    } else if (parent?.kind() === "member_expression" && parent.field("object")?.equals(req)) {
      out.inline.push(req);
    }
  }
  return out;
}

/** The function around `node`, module top level, or the spot that cannot hold `await`. */
function scopeOf(node: SgNode, _file: Root): Scope {
  let child = node;
  for (let parent = node.parent(); parent; child = parent, parent = parent.parent()) {
    const kind = parent.kind();
    if (FN_KINDS.has(String(kind))) {
      if (child.kind() === "formal_parameters") return { kind: "stop", reason: "param-default", node: parent };
      return { kind: "fn", fn: parent };
    }
    if (kind === "decorator") return { kind: "stop", reason: "decorator", node: parent };
    if (kind === "public_field_definition" || kind === "field_definition" || kind === "class_static_block") {
      return { kind: "stop", reason: "class-field", node: parent };
    }
  }
  return { kind: "top" };
}

function isAsync(fn: SgNode): boolean {
  return fn.children().some((c) => c.kind() === "async");
}

/** Why a function itself cannot become async. */
function functionBlock(fn: SgNode): { reason: Reason; detail: string } | null {
  const kind = fn.kind();
  if (kind === "generator_function_declaration" || kind === "generator_function") {
    return { reason: "generator", detail: "is a generator; async would change for-of into an async iterator" };
  }
  const returnType = fn.field("return_type")?.kind();
  if (returnType === "type_predicate_annotation" || returnType === "asserts_annotation") {
    return { reason: "return-type", detail: "returns a type predicate or assertion; an async function can't" };
  }
  const binding = fn.parent();
  if (binding?.kind() === "variable_declarator" && binding.field("value")?.equals(fn) && binding.field("type")) {
    return { reason: "return-type", detail: `is bound to a typed variable (${oneLine(binding.field("type")!.text())}); its type would need a Promise` };
  }
  if (kind !== "method_definition") return null;
  const tokens: string[] = fn.children().map((c) => String(c.kind()));
  if (fn.field("name")?.text() === "constructor") return { reason: "constructor", detail: "is a constructor" };
  if (tokens.includes("get")) return { reason: "getter", detail: "is a getter; async get is a syntax error" };
  if (tokens.includes("set")) return { reason: "setter", detail: "is a setter; async set is a syntax error" };
  if (tokens.includes("*")) return { reason: "generator", detail: "is a generator method" };
  if (tokens.some((t) => METHOD_MODIFIERS.has(t)) || fn.prev()?.kind() === "decorator") {
    return { reason: "cant-edit-modifiers", detail: "has decorators or modifiers; no edit helper places async after them" };
  }
  return null;
}

/** The `async` edit: before `function`, before an arrow's parameters, before a method's name. */
function asyncEdit(fn: SgNode): Edit {
  if (fn.kind() === "method_definition") {
    const name = fn.field("name")!;
    return name.replace(`async ${name.text()}`);
  }
  const first = fn.children()[0]!;
  return first.replace(`async ${first.text()}`);
}

/** A declared return type `T` becomes `Promise<T>`; one that is already a Promise stays. */
function returnTypeEdit(fn: SgNode): Edit | null {
  const annotation = fn.field("return_type");
  if (annotation?.kind() !== "type_annotation") return null;
  const type = annotation.children().find((c) => c.isNamed());
  if (!type || /^(Promise|PromiseLike)\s*</.test(type.text())) return null;
  return type.replace(`Promise<${type.text()}>`);
}

/** A function declaration, or a function bound to a `const`/`let`: nothing outside the file's code calls it by a name the graph can't see. */
function isPlainLocal(fn: SgNode): boolean {
  if (fn.kind() === "function_declaration") return true;
  const parent = fn.parent();
  return parent?.kind() === "variable_declarator" && Boolean(parent.field("value")?.equals(fn));
}

/** The name a function is known by: its declaration, its variable, or its method name. */
function nameNode(fn: SgNode): SgNode | null {
  const own = fn.field("name");
  if (own) return own;
  const parent = fn.parent();
  if (parent?.kind() === "variable_declarator" && parent.field("value")?.equals(fn)) return parent.field("name");
  if (parent?.kind() === "pair" && parent.field("value")?.equals(fn)) return parent.field("key");
  if (parent?.kind() === "assignment_expression") return parent.field("left");
  return null;
}

function functionLabel(fn: SgNode): string {
  const name = nameNode(fn);
  if (name) return name.text();
  return fn.kind() === "arrow_function" ? "the arrow function" : "the anonymous function";
}

/** Exported from its module: `export function`, `export const f = ...`, `export { f }`, a method of an exported class, or `module.exports`. */
function isExported(fn: SgNode, sy: ReturnType<typeof symbols>): boolean {
  const statementOf = (node: SgNode) => node.ancestors().find((a) => a.kind() === "export_statement");
  if (fn.kind() === "method_definition") {
    const cls = fn.ancestors().find((a) => a.kind() === "class_declaration" || a.kind() === "class");
    return cls ? Boolean(statementOf(cls)) || isExported(cls, sy) : false;
  }
  if (fn.parent()?.kind() === "export_statement") return true;
  const declarator = fn.parent()?.kind() === "variable_declarator" ? fn.parent() : null;
  if (declarator?.parent()?.parent()?.kind() === "export_statement") return true;
  const name = nameNode(fn);
  if (!name) return false;
  for (const { node } of sy.references.get(name) ?? []) {
    if (relPath(node) !== relPath(fn)) continue;
    if (node.ancestors().some((a) => a.kind() === "export_specifier")) return true;
    const assignment = node.ancestors().find((a) => a.kind() === "assignment_expression");
    const left = assignment?.field("left")?.text() ?? "";
    if (left === "module.exports" || left.startsWith("module.exports.") || left.startsWith("exports.")) return true;
  }
  return false;
}

/** The file is part of a library's public API: `publicSpecifiers` says so, and the package is a library. */
function isPublic(file: Root, cache: Map<string, boolean>): boolean {
  let specifiers: string[] = [];
  try {
    specifiers = publicSpecifiers(file.root);
  } catch {
    return false;
  }
  if (!specifiers.length) return false;
  const manifest = nearestPackageJson(file.path);
  if (!manifest) return false;
  let library = cache.get(manifest);
  if (library === undefined) {
    const pkg = readJson(manifest);
    library = Boolean(pkg && (pkg.exports !== undefined || pkg.private !== true));
    cache.set(manifest, library);
  }
  return library;
}

/** A use of the function's name that is not one of its resolved calls, import or export. */
function unresolvedUse(fn: SgNode, sites: readonly SgNode[], sy: ReturnType<typeof symbols>): SgNode | null {
  const name = nameNode(fn);
  if (!name) return null;
  for (const { node } of sy.references.get(name) ?? []) {
    if (node.equals(name)) continue;
    if (sites.some((site) => site.field("function")?.contains(node))) continue;
    const parentKind = node.parent()?.kind() ?? "";
    if (parentKind === "import_specifier" || parentKind === "export_specifier" || parentKind === "import_clause") continue;
    if (node.ancestors().some((a) => a.kind() === "import_statement" || a.kind() === "export_clause")) continue;
    // `module.exports = { f }` / `exports.f = f`: an export, handled by isExported.
    const assignment = node.ancestors().find((a) => a.kind() === "assignment_expression");
    const left = assignment?.field("left")?.text() ?? "";
    if (left === "module.exports" || left.startsWith("module.exports.") || left.startsWith("exports.")) continue;
    if (fn.contains(node)) {
      // Recursion through its own name is a call the graph already has; anything else is a use.
      const parent = node.parent();
      if (parent?.kind() === "call_expression" && parent.field("function")?.equals(node)) continue;
    }
    return node;
  }
  return null;
}

const OTHER_LANGUAGES: Record<Language, RegExp> = {
  typescript: /\.(tsx|js|mjs|cjs|jsx)$/,
  tsx: /\.(ts|mts|cts|js|mjs|cjs|jsx)$/,
  javascript: /\.(ts|mts|cts|tsx|jsx)$/,
  jsx: /\.(ts|mts|cts|tsx|js|mjs|cjs)$/,
};

/** A file of another language that imports this function's file and names it. */
function otherLanguageImporter(
  file: Root,
  fn: SgNode,
  language: Language,
  allPaths: readonly string[],
  sy: ReturnType<typeof symbols>,
): string | null {
  const name = nameNode(fn)?.text();
  if (!name) return null;
  for (const path of allPaths) {
    if (!OTHER_LANGUAGES[language].test(path) || path.endsWith(".d.ts")) continue;
    const text = files.read(path);
    if (!text.includes(name)) continue;
    for (const match of text.matchAll(/(?:from\s+|require\(\s*|import\(\s*)["'](\.[^"']*)["']/g)) {
      let resolved: string | null = null;
      try {
        resolved = sy.resolveModule(path, match[1]!);
      } catch {
        resolved = null;
      }
      if (resolved && (resolved === file.path || resolved.endsWith(`/${file.path}`))) return path;
    }
  }
  return null;
}

type Consumption = "awaited" | "void" | "consumed" | null;

/** How a call's value is used already: under `await`, dropped with `void`, or handed to `Promise.*` / `.then`. */
function consumption(site: SgNode, df: ReturnType<typeof dataflow>): Consumption {
  let parent = site.parent();
  while (parent?.kind() === "parenthesized_expression") parent = parent.parent();
  if (parent?.kind() === "await_expression") return "awaited";
  if (parent?.kind() === "unary_expression" && parent.children()[0]?.text() === "void") return "void";
  for (const edge of df.uses.get(site) ?? []) {
    if (edge.via === "argument" && /^Promise\.(all|allSettled|race|any)$/.test(edge.name ?? "")) return "consumed";
    if (edge.via === "receiver" && /\.(then|catch|finally)$/.test(edge.node.field("function")?.text() ?? "")) return "consumed";
  }
  // `Promise.all([a(), b()])`: the value is captured in an array handed to Promise.*.
  if (parent?.kind() === "array") {
    const call = parent.parent()?.parent();
    if (call?.kind() === "call_expression" && /^Promise\.(all|allSettled|race|any)$/.test(call.field("function")?.text() ?? "")) {
      return "consumed";
    }
  }
  return null;
}

/** ESM gets top-level await: `.mjs`/`.mts`, `"type": "module"`, or import/export syntax. */
function isEsm(path: string, root: SgRoot): boolean {
  if (/\.(mjs|mts)$/.test(path)) return true;
  if (/\.(cjs|cts)$/.test(path)) return false;
  const manifest = nearestPackageJson(path);
  if (manifest && readJson(manifest)?.type === "module") return true;
  const top = root.root();
  if (top.find({ rule: { kind: "call_expression", pattern: "require($$$)" } })) return false;
  if (top.find({ rule: { pattern: "module.exports" } })) return false;
  return top.children().some((c) => c.kind() === "import_statement" || c.kind() === "export_statement");
}

function nearestPackageJson(path: string): string | null {
  const parts = path.split("/").slice(0, -1);
  for (let i = parts.length; i >= 0; i--) {
    const candidate = [...parts.slice(0, i), "package.json"].join("/");
    if (files.exists(candidate)) return candidate;
  }
  return null;
}

function readJson(path: string): Record<string, unknown> | null {
  try {
    return JSON.parse(files.read(path)) as Record<string, unknown>;
  } catch {
    return null;
  }
}
