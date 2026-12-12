import type { Edit, SgNode } from "codemod/ast-grep";
import { code, replace } from "codemod/ast-edit";

/** `file:line:column` of `node`, for messages. */
export function where(node: SgNode): string {
  const { start } = node.range();
  const root = node.getRoot();
  return `${root.relativeFilename?.() ?? root.filename()}:${start.line + 1}:${start.column + 1}`;
}

export function unquote(text: string): string {
  return text.replace(/^['"`]|['"`]$/g, "");
}

/** The expression a call is made on (`app` in `app.head(...)`), or null. */
export function receiverOf(call: SgNode): SgNode | null {
  const callee = call.field("function");
  return callee?.is("member_expression") ? callee.field("object") : null;
}

/** Whether evaluating `node` twice is the same as once: a name, or a member chain of names. */
export function isPure(node: SgNode | null | undefined): boolean {
  if (!node) return false;
  if (node.is("identifier") || node.is("this")) return true;
  if (node.is("member_expression")) return isPure(node.field("object"));
  return false;
}

/** One edit that keeps `anchor` (edits inside it still land) followed or extended by text that grows as names are asked for. */
interface Growing {
  edit: Edit;
  modules: Map<string, { name: string; local: string }[]>;
}

/** Helpers share plain edit data by file text, but always resolve the anchor in the caller's tree. */
const plans = new Map<string, { text: string; merges: Map<string, Growing>; tail: Growing | null }>();

const BINDING_KINDS = ["identifier", "type_identifier", "shorthand_property_identifier_pattern"];

/** Names the file binds or reads (not property names, which can't clash with an import). */
function namesIn(program: SgNode): Set<string> {
  return new Set(program.findAll({ rule: { any: BINDING_KINDS.map((kind) => ({ kind })) } }).map((n) => n.text()));
}

function list(names: { name: string; local: string }[]): string {
  return [...names]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((n) => (n.name === n.local ? n.name : `${n.name} as ${n.local}`))
    .join(", ");
}

function growing(anchor: SgNode): Growing {
  return { edit: replace(anchor, code("$ANCHOR", { ANCHOR: anchor })), modules: new Map() };
}

/**
 * `name` from `module` in `node`'s file: the local name to use, and the import
 * edit to commit with it. Calls for one file share their edits, which list
 * every name asked for, so edits from separate helpers merge into one import
 * per module. Reuses an existing import of the name.
 */
export function importName(node: SgNode, module: string, name: string): { name: string; edits: Edit[] } {
  const program = node.getRoot().root();
  const imports = program.children().filter((s) => s.is("import_statement") && !s.text().startsWith("import type"));
  const from = (s: SgNode) => unquote(s.field("source")?.text() ?? "");
  for (const statement of imports.filter((s) => from(s) === module)) {
    for (const spec of statement.findAll({ rule: { kind: "import_specifier" } })) {
      if (!spec.text().startsWith("type ") && spec.field("name")?.text() === name) return { name: (spec.field("alias") ?? spec.field("name"))!.text(), edits: [] };
    }
  }
  const root = program.getRoot();
  const file = root.filename();
  const text = root.source();
  let plan = plans.get(file);
  if (plan?.text !== text) {
    plan = { text, merges: new Map(), tail: null };
    plans.set(file, plan);
  }
  const merge = imports.find((s) => from(s) === module && s.find({ rule: { kind: "import_specifier" } }));
  const anchor = merge
    ? merge.findAll({ rule: { kind: "import_specifier" } }).at(-1)!
    : program.children().filter((s) => s.is("import_statement")).at(-1);
  if (!anchor) throw new Error(`${where(node)}: the file has no imports to add ${name} from ${module} after`);
  let target: Growing;
  if (merge) {
    if (!plan.merges.has(module)) plan.merges.set(module, growing(anchor));
    target = plan.merges.get(module)!;
  } else {
    plan.tail ??= growing(anchor);
    target = plan.tail;
  }
  const names = target.modules.get(module) ?? [];
  target.modules.set(module, names);
  const known = names.find((n) => n.name === name);
  let local = known?.local ?? name;
  if (!known) {
    const taken = namesIn(program);
    for (const g of [...plan.merges.values(), plan.tail]) for (const ns of g?.modules.values() ?? []) for (const n of ns) taken.add(n.local);
    for (let n = 2; taken.has(local); n++) local = `${name}${n}`;
    names.push({ name, local });
  }
  /** Refresh the edit's tree metadata without changing its shared identity. */
  Object.assign(target.edit, replace(anchor, code("$ANCHOR", { ANCHOR: anchor })));
  const anchorText = anchor.text();
  const quote = /from\s+(['"])/.exec(anchorText)?.[1] ?? '"';
  const semi = anchorText.trimEnd().endsWith(";") ? ";" : "";
  target.edit.insertedText = merge
    ? `${anchorText}, ${list(names)}`
    : anchorText + [...target.modules].map(([mod, imported]) => `\nimport { ${list(imported)} } from ${quote}${mod}${quote}${semi}`).join("");
  return { name: local, edits: [target.edit] };
}
