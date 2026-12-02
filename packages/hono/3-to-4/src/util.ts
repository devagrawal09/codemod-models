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
  render: () => string;
}

/** Per file: names added to imports already there (by module), and new import statements after the last import. */
// Keyed by the program node's key: getRoot() gives a new object on every call.
const plans = new Map<string, { merges: Map<string, Growing>; tail: Growing | null }>();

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

function growing(anchor: SgNode, render: (modules: Growing["modules"]) => string): Growing {
  const modules: Growing["modules"] = new Map();
  return { edit: replace(anchor, code("$ANCHOR", { ANCHOR: anchor })), modules, render: () => render(modules) };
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
  if (!plans.has(program.key())) plans.set(program.key(), { merges: new Map(), tail: null });
  const plan = plans.get(program.key())!;
  const merge = imports.find((s) => from(s) === module && s.find({ rule: { kind: "import_specifier" } }));
  let target: Growing;
  if (merge) {
    const anchor = merge.findAll({ rule: { kind: "import_specifier" } }).at(-1)!;
    if (!plan.merges.has(module)) plan.merges.set(module, growing(anchor, (m) => `${anchor.text()}, ${list(m.get(module) ?? [])}`));
    target = plan.merges.get(module)!;
  } else {
    const anchor = program.children().filter((s) => s.is("import_statement")).at(-1);
    if (!anchor) throw new Error(`${where(node)}: the file has no imports to add ${name} from ${module} after`);
    const quote = /from\s+(['"])/.exec(anchor.text())?.[1] ?? '"';
    const semi = anchor.text().trimEnd().endsWith(";") ? ";" : "";
    plan.tail ??= growing(anchor, (m) => anchor.text() + [...m].map(([mod, names]) => `\nimport { ${list(names)} } from ${quote}${mod}${quote}${semi}`).join(""));
    target = plan.tail;
  }
  const names = target.modules.get(module) ?? [];
  target.modules.set(module, names);
  const known = names.find((n) => n.name === name);
  if (known) return { name: known.local, edits: [target.edit] };
  const taken = namesIn(program);
  for (const g of [...plan.merges.values(), plan.tail]) for (const ns of g?.modules.values() ?? []) for (const n of ns) taken.add(n.local);
  let local = name;
  for (let n = 2; taken.has(local); n++) local = `${name}${n}`;
  names.push({ name, local });
  target.edit.insertedText = target.render();
  return { name: local, edits: [target.edit] };
}
