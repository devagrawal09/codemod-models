/**
 * @codemod-models/js-modules-cjs-to-esm: helpers that move simple CommonJS files to ES modules, and flag the
 * callers that still `require()` them. They read and write with `@codemod-models/js-modules-1`. The rules and
 * output are those of Dot's standalone commonjs-to-esm codemod (batch 5), whose fixtures are this package's
 * specs; GAPS.md lists where they differ.
 */
import { parse, type Edit, type SgNode } from "codemod/ast-grep";
import { insertBefore } from "codemod/ast-edit";
import { files } from "codemod/files";
import {
  exportText, fileMetaShim, findCommonJsReferences, findExportAssignments, findFileMetaUses, findHazards, findRequires, hasEsmSyntax,
  importText, nameAllocator, resolveRequire, type ExportAssignment, type HazardKind, type RequireCall,
} from "@codemod-models/js-modules-1";

type Node = SgNode;

/** The comment a flagged caller gets; a file that has it anywhere is left as it is. */
export const CALLER_TODO = "TODO(codemod-cjs-to-esm):";

/** Directories whose files are neither moved nor flagged. */
export const EXCLUDED_DIRS = new Set(["node_modules", "dist", "build", ".git"]);

/** Hazards that keep a file CommonJS: ESM can't say them, or says them differently (it is always strict). */
const BLOCKING: ReadonlySet<HazardKind> = new Set<HazardKind>([
  "mixed-syntax", "top-level-this", "sloppy-this", "top-level-return", "with-statement", "delete-identifier",
]);

/** Free names whose meaning ESM changes: `arguments` and `eval` (strict mode). */
const UNSAFE_NAMES = new Set(["arguments", "eval"]);

function walk(root: Node): Node[] {
  const out: Node[] = [];
  const stack = [root];
  while (stack.length) {
    const node = stack.pop()!;
    out.push(node);
    stack.push(...node.children().reverse());
  }
  return out;
}

function named(node: Node): Node[] {
  return node.children().filter((c) => c.isNamed() && c.kind() !== "comment");
}

function at(node: Node): number {
  return node.range().start.index;
}

function hasComment(node: Node): boolean {
  return walk(node).some((c) => c.kind() === "comment");
}

/**
 * Whether a require's specifier is one an `import` can take as written: a builtin or package name, or a relative
 * path that names a `.js` or `.cjs` file. Extensionless and JSON specifiers stay (see GAPS.md).
 */
function importable(call: RequireCall): boolean {
  const text = call.argument?.text() ?? "";
  if (call.argument?.kind() !== "string" || !/^(['"])[A-Za-z0-9_@./:+-]+\1$/.test(text)) return false;
  const specifier = call.specifier!;
  if (call.specifierKind === "relative") return /\.(?:js|cjs)$/.test(specifier);
  return /^(?:node:[A-Za-z_][\w/-]*|(?:@[\w.-]+\/)?[\w-][\w.-]*)$/.test(specifier);
}

/** The require that is a statement's whole content (`require("x");`, `const x = require("x");`), if it can move. */
function movableRequire(statement: Node, requires: RequireCall[]): RequireCall | undefined {
  const call = requires.find((r) => at(r.statement) === at(statement) && r.topLevel);
  if (!call || call.optional || !importable(call)) return undefined;
  if (call.form === "side-effect") return call;
  const declarators = named(statement);
  if (call.declarationKind !== "const" || declarators.length !== 1) return undefined;
  if (call.form === "binding") return call;
  if (call.form === "destructured" && call.names) return call;
  return undefined;
}

/** The export assignment that is a statement's whole content, if it can move. */
function movableExport(statement: Node, assignments: ExportAssignment[]): ExportAssignment | undefined {
  return assignments.find((e) => at(e.statement) === at(statement) && e.topLevel && e.operator === "=" && e.bindable &&
    (e.form === "default" || e.form === "named"));
}

export interface ConvertResult {
  changes: Edit[];
  /** Whether the file moved to ESM. */
  converted: boolean;
  /** Why it didn't, when it has CommonJS in it: a hazard kind, or `flagged`, `syntax-error`, `unmoved-require`, `unmoved-export`, `module-reference`, `dirname-use`, `unsafe-name:<name>`. */
  reason: string | null;
}

const none = (reason: string | null): ConvertResult => ({ changes: [], converted: false, reason });

/**
 * Moves a CommonJS file to ESM, all or nothing: a leading block of requires to imports, top-level
 * `module.exports =`/`exports.x =` to exports, `__dirname`/`__filename` to a shim from `import.meta.url`.
 * Anything else that depends on CommonJS leaves the file as it is, with the reason.
 */
export function convertFile(root: Node): ConvertResult {
  const program = root;
  const nodes = walk(program);
  if (nodes.some((n) => n.kind() === "comment" && n.text().includes(CALLER_TODO))) return none("flagged");
  if (nodes.some((n) => n.kind() === "ERROR")) return none("syntax-error");
  if (hasEsmSyntax(program)) return none(null);
  const blocking = findHazards(program).find((h) => BLOCKING.has(h.kind));
  if (blocking) return none(blocking.kind);
  const unsafe = nodes.find((n) => n.kind() === "identifier" && (UNSAFE_NAMES.has(n.text()) || n.text().includes("\\")));
  if (unsafe) return none(`unsafe-name:${unsafe.text()}`);

  const meta = findFileMetaUses(program).filter((u) => u.name === "__dirname" || u.name === "__filename");
  if (meta.some((u) => u.shadowed || u.access !== "read")) return none("dirname-use");
  const requires = findRequires(program);
  const assignments = findExportAssignments(program);
  const names = nameAllocator(program);
  const plans = new Map<number, string>();
  const handled = new Set<number>();
  const exported = new Set<string>();
  const statements = named(program).filter((s) => s.kind() !== "hash_bang_line");
  let requireBlock = true;
  let directives = true;
  let firstBody: Node | undefined;

  for (const statement of statements) {
    const expression = statement.kind() === "expression_statement" ? named(statement)[0] : undefined;
    if (directives && expression?.kind() === "string") continue;
    directives = false;
    firstBody ??= statement;
    if (requireBlock && !hasComment(statement)) {
      const call = movableRequire(statement, requires);
      if (call) {
        const text = importText(call, { moduleName: call.form === "destructured" ? names.fresh("__cjsModule") : undefined, jsonAttribute: false })!;
        plans.set(at(statement), text);
        handled.add(at(call.node.field("function")!));
        /** Destructuring can run getters: no later load is hoisted above it. */
        if (call.form === "destructured") requireBlock = false;
        continue;
      }
    }
    requireBlock = false;
    if (!expression || hasComment(statement)) continue;
    const assignment = movableExport(statement, assignments);
    if (!assignment) continue;
    if (exported.has(assignment.name!)) return none("export-reassigned");
    exported.add(assignment.name!);
    handled.add(at(assignment.object));
    const local = assignment.name !== "default" && names.uses(assignment.name!) ? names.fresh("__cjsExport") : undefined;
    plans.set(at(statement), exportText(assignment, { local })!);
  }

  const left = findCommonJsReferences(program).find((r) => !r.shadowed && !handled.has(at(r.node)));
  if (left) return none(left.name === "require" ? "unmoved-require" : left.name === "module" && left.role !== "module-exports" ? "module-reference" : "unmoved-export");
  if (exported.has("default") && exported.size > 1) return none("default-and-named");
  const dirname = meta.some((u) => u.name === "__dirname");
  const filename = meta.some((u) => u.name === "__filename");
  if ((dirname || filename) && firstBody) {
    const shim = fileMetaShim({
      dirname,
      filename,
      names: { dirname: dirname ? names.fresh("__cjsDirname") : undefined, fileURLToPath: names.fresh("__cjsFileURLToPath") },
    });
    plans.set(at(firstBody), shim + (plans.get(at(firstBody)) ?? firstBody.text()));
  }
  const changes = statements.filter((s) => plans.has(at(s))).map((s) => s.replace(plans.get(at(s))!));
  return { changes, converted: changes.length > 0, reason: null };
}

/** Whether `path` is a `.js` file outside node_modules, dist, build and .git: what the move converts. */
export function isCandidate(path: string): boolean {
  return path.endsWith(".js") && !path.split("/").some((part) => EXCLUDED_DIRS.has(part));
}

/** Whether `convertFile` moves the target's file at `path` as it is now. */
export function willConvert(path: string): boolean {
  let text: string;
  try {
    text = files.read(path);
  } catch {
    return false;
  }
  return convertFile(parse("tsx", text).root()).converted;
}

export interface FlagResult {
  changes: Edit[];
  /** The files the flagged requires load. */
  targets: string[];
}

/**
 * Flags each relative `require()` in the file at `path` whose target `.js` file the move converts: the call keeps
 * its argument, with a comment before it naming the target. `converts` answers for a target path (cache it across
 * files).
 */
export function flagCallers(root: Node, path: string, converts: (target: string) => boolean = willConvert): FlagResult {
  if (!path || path.split("/").some((part) => EXCLUDED_DIRS.has(part))) return { changes: [], targets: [] };
  const changes: Edit[] = [];
  const targets: string[] = [];
  for (const call of findRequires(root)) {
    const args = call.node.field("arguments");
    if (!args || !call.argument || args.text().includes(CALLER_TODO)) continue;
    if (call.argument.kind() !== "string" || !/^(['"])(\.\.?\/[\w./ @%:+~$-]*|\.{1,2})\1$/.test(call.argument.text())) continue;
    const target = resolveRequire(path, call.specifier!)?.path;
    if (!target || target === path || !isCandidate(target) || !converts(target)) continue;
    const display = target.replace(/\*\//g, "* /").replace(/[\r\n\u2028\u2029]/g, " ");
    changes.push(call.argument.replace(
      `/* ${CALLER_TODO} Review this CommonJS load before using the ESM target (${display}); ` +
      `migrate the caller to import or keep a CJS entry point. */ ${call.argument.text()}`,
    ));
    targets.push(target);
  }
  return { changes, targets };
}

/** The edit that adds `"type": "module"` to a package.json's root object, or null when it has a `"type"` or no keys. */
export function setModuleType(json: Node): Edit | null {
  const object = json.kind() === "object" ? json : json.find({ rule: { kind: "object" } });
  if (!object) return null;
  const pairs = named(object).filter((p) => p.kind() === "pair");
  if (!pairs.length || pairs.some((p) => p.field("key")?.text() === '"type"')) return null;
  return insertBefore(pairs[0]!, '"type": "module"');
}
