import type { SgNode } from "codemod/ast-grep";

function named(node: SgNode | null | undefined): SgNode[] {
  return node?.children().filter((n) => n.isNamed() && n.kind() !== "comment") ?? [];
}

function string(node: SgNode | null | undefined): string | null {
  if (node?.kind() !== "string") return null;
  return /^(['"])([^'"\\\r\n]*)\1$/.exec(node.text())?.[2] ?? null;
}

function same(a: SgNode | null | undefined, b: SgNode): boolean {
  return !!a && a.range().start.index === b.range().start.index && a.range().end.index === b.range().end.index;
}

function nodesOf(root: SgNode): SgNode[] {
  const out = [], stack = [root];
  while (stack.length) {
    const n = stack.pop()!;
    out.push(n);
    stack.push(...named(n).reverse());
  }
  return out;
}

export interface DateFnsBinding {
  node: SgNode;
  local: SgNode;
  module: string;
  /** Null for the root namespace. */
  imported: string | null;
  form: "named" | "namespace" | "require-property" | "require-namespace";
}

function entry(module: string | null): string | null | undefined {
  if (module === "date-fns") return null;
  return /^date-fns\/([A-Za-z][A-Za-z0-9]*)$/.exec(module ?? "")?.[1];
}

/** Reads runtime named/namespace imports and standalone const requires from date-fns 3 and its function subpaths. */
export function findBindings(root: SgNode): DateFnsBinding[] {
  const found: DateFnsBinding[] = [];
  for (const node of named(root)) {
    if (node.kind() === "import_statement" && !node.children().some((n) => n.kind() === "type")) {
      const module = string(node.field("source"));
      const subpath = entry(module);
      if (!module || subpath === undefined) continue;
      const clause = named(node).find((n) => n.kind() === "import_clause");
      for (const part of named(clause)) {
        if (part.kind() === "namespace_import") {
          const local = named(part)[0];
          if (local) found.push({ node, local, module, imported: null, form: "namespace" });
        } else if (part.kind() === "named_imports") {
          for (const spec of named(part)) {
            if (spec.kind() !== "import_specifier" || spec.children().some((n) => n.kind() === "type")) continue;
            const name = spec.field("name");
            const local = spec.field("alias") ?? name;
            if (name && local?.kind() === "identifier" && (!subpath || name.text() === subpath)) {
              found.push({ node, local, module, imported: name.text(), form: "named" });
            }
          }
        }
      }
    } else if (node.kind() === "lexical_declaration" && node.children().some((n) => n.kind() === "const")) {
      for (const decl of named(node)) {
        const name = decl.field("name"), value = decl.field("value");
        const fn = value?.field("function");
        if (value?.kind() !== "call_expression" || fn?.kind() !== "identifier" || fn.text() !== "require"
          || value.children().some((n) => ["optional_chain", "?.", "type_arguments"].includes(n.kind()))) continue;
        const args = named(value.field("arguments"));
        const module = args.length === 1 ? string(args[0]) : null;
        const subpath = entry(module);
        if (!module || subpath === undefined) continue;
        if (name?.kind() === "identifier") {
          found.push({ node, local: name, module, imported: null, form: "require-namespace" });
        } else if (name?.kind() === "object_pattern") {
          for (const prop of named(name)) {
            const key = prop.kind() === "shorthand_property_identifier_pattern" ? prop : prop.field("key");
            const local = prop.kind() === "shorthand_property_identifier_pattern" ? prop : prop.field("value");
            const imported = string(key) ?? key?.text();
            if (imported && local && ["identifier", "shorthand_property_identifier_pattern"].includes(local.kind())
              && (!subpath || imported === subpath)) {
              found.push({ node, local, module, imported, form: "require-property" });
            }
          }
        }
      }
    }
  }
  return found;
}

export interface DateFnsCall {
  node: SgNode;
  binding: DateFnsBinding;
  api: string;
  args: SgNode[];
  optional: boolean;
}

/** Calls through lexical name matches. A possible shadow/rebind of a name suppresses its calls. */
export function findCalls(root: SgNode, bindings = findBindings(root)): DateFnsCall[] {
  const nodes = nodesOf(root);
  const names = nodes.filter((n) => ["identifier", "type_identifier", "shorthand_property_identifier",
    "shorthand_property_identifier_pattern"].includes(n.kind()));
  if (names.some((n) => n.text().includes("\\")) || nodes.some((n) => n.kind() === "with_statement")) return [];
  const requireIsPlain = names.filter((n) => n.text() === "require")
    .every((n) => n.parent()?.kind() === "call_expression" && same(n.parent()?.field("function"), n));
  const found: DateFnsCall[] = [];
  for (const binding of bindings) {
    if (binding.form.startsWith("require-") && !requireIsPlain) continue;
    const uses = names.filter((n) => n.text() === binding.local.text() && !same(n, binding.local));
    const calls: DateFnsCall[] = [];
    let ambiguous = false;
    for (const use of uses) {
      const member = use.parent();
      if (use.kind() !== "identifier") { ambiguous = true; break; }
      let api = binding.imported;
      let callee = use;
      if (!api) {
        if (member?.kind() !== "member_expression" || !same(member.field("object"), use)) { ambiguous = true; break; }
        callee = member;
        api = member.field("property")?.text() ?? null;
      }
      const node = callee.parent();
      if (!api || node?.kind() !== "call_expression" || !same(node.field("function"), callee)) { ambiguous = true; break; }
      const subpath = entry(binding.module);
      if (subpath && api !== subpath) continue;
      const optional = [node, callee].some((n) => n.children().some((c) => ["optional_chain", "?."].includes(c.kind())));
      calls.push({ node, binding, api, args: named(node.field("arguments")), optional });
    }
    if (!ambiguous) found.push(...calls);
  }
  return found.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** Reads the date, pattern and options in a call to date-fns `format`. Does not evaluate its arguments. */
export function formatOf(call: DateFnsCall) {
  if (call.api !== "format") return null;
  const [date, pattern, options] = call.args;
  return { date: date ?? null, pattern: pattern ?? null, literalPattern: string(pattern), options: options ?? null };
}

export interface FunctionImport {
  readonly form: "esm" | "cjs";
  readonly quote?: "'" | '"';
}

/** Builds a batch of root date-fns imports and expressions without committing edits. */
export function dateFnsImports(source: string, { form, quote = '"' }: FunctionImport) {
  const taken = new Set(source.match(/[$A-Z_a-z][$\w]*/g) ?? []);
  const imported = new Map<string, string>();
  function fresh(base: string) {
    let candidate = base, i = 1;
    while (taken.has(candidate)) candidate = base + ++i;
    taken.add(candidate);
    return candidate;
  }
  function use(name: string) {
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(name)) throw new Error(`Not a date-fns export name: ${name}`);
    const alias = imported.get(name) ?? fresh("__df" + name[0].toUpperCase() + name.slice(1));
    imported.set(name, alias);
    return alias;
  }
  function invoke(name: string, ...args: string[]) {
    return `${use(name)}(${args.join(", ")})`;
  }
  return {
    invoke,
    /** Uses a date expression once. date-fns format throws for invalid dates; this lets callers supply a fallback. */
    formatOr(date: string, pattern: string, invalid: string) {
      const value = fresh("__formatDate");
      return `((${value}) => ${invoke("isValid", value)} ? ${invoke("format", value, JSON.stringify(pattern))}`
        + ` : ${JSON.stringify(invalid)})(${date})`;
    },
    statement(): string {
      const entries = [...imported].sort(([a], [b]) => a < b ? -1 : 1);
      if (!entries.length) return "";
      const members = entries.map(([name, alias]) => form === "esm" ? `${name} as ${alias}` : `${name}: ${alias}`).join(", ");
      const module = `${quote}date-fns${quote}`;
      return form === "esm" ? `import { ${members} } from ${module};` : `const { ${members} } = require(${module});`;
    },
  };
}
