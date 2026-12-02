// ORM: string paths become attributes, Query.get becomes Session.get, rows
// are read by name through `._mapping`.
import { parse, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";
import { code, insertBefore, remove, replace } from "codemod/ast-edit";
import type { LoaderOption, Model, Query } from "@codemod-models/sqlalchemy-1";
import { argumentNodes, empty, holes, relativePath, importer, literalText, methodName, receiverOf, sa1, unwrap, where, type Rewrite } from "./util.ts";

/** `*_all` loaders: each loads every step of its path. */
const ALL_LOADERS: Record<string, string> = { joinedload_all: "joinedload", subqueryload_all: "subqueryload", selectinload_all: "selectinload", defaultload_all: "defaultload" };

/** Query methods 2.0 removed, and what to do instead. */
export const REMOVED_QUERY_METHODS: Record<string, string> = {
  from_self: "select from a subquery: `select(...).select_from(q.subquery())`",
  select_entity_from: "use `select_from()` with an aliased entity",
  values: "use `with_entities(...)`",
  value: "use `with_entities(col).scalar()`",
  with_polymorphic: "use `with_polymorphic()` from sqlalchemy.orm as the entity",
};

type Imports = ReturnType<typeof importer>;

/** The module a file is, from its path: `app/models/user.py` → `app.models.user`. */
function moduleOf(node: SgNode): string {
  return relativePath(node.getRoot().filename()).replace(/\.py$/, "").replace(/\/__init__$/, "").replace(/\//g, ".");
}

/** The name `root`'s file can use for a mapped class: its own, an imported one, or a new import from the class's module. */
function classNameIn(root: SgNode, model: Model, imports: Imports): string {
  if (model.node.getRoot().filename() === root.getRoot().filename()) return model.name;
  const bound = root.findAll({ rule: { any: [{ kind: "import_from_statement" }, { kind: "class_definition" }] } }).some((s) => {
    if (s.is("class_definition")) return s.field("name")?.text() === model.name;
    return s.children().some((c) => (c.is("dotted_name") && c.id() !== s.field("module_name")?.id() && c.text() === model.name) || (c.is("aliased_import") && c.field("alias")?.text() === model.name));
  });
  return bound ? model.name : imports.name(moduleOf(model.node), model.name);
}

const byName = new Map<string, Model | null>();

/** The mapped class named `name`: in `near`'s file, else the one file of the target that defines a class of that name. */
function modelNamed(name: string, near: SgNode): Model | null {
  const { findModels } = sa1();
  const local = findModels(near.getRoot().root()).find((m) => m.name === name);
  if (local) return local;
  if (byName.has(name)) return byName.get(name)!;
  const defines = new RegExp(`^class\\s+${name}\\b`, "m");
  const found: Model[] = [];
  for (const path of files.list("**/*.py")) {
    if (/(^|\/)(\.?venv|site-packages|node_modules)\//.test(path)) continue;
    const text = files.read(path);
    if (!defines.test(text)) continue;
    found.push(...findModels(parse({ path, text, language: "python" }).root()).filter((m) => m.name === name));
  }
  const model = found.length === 1 ? found[0]! : null;
  byName.set(name, model);
  return model;
}

/** `Model.key` for a mapped attribute, and the class it leads to for a relationship. */
function attributeOf(model: Model, key: string): { target: Model | null } | null {
  const { relationshipsOf, columnsOf, targetOf } = sa1();
  const rel = relationshipsOf(model).find((r) => r.key === key);
  if (rel) return { target: targetOf(rel) ?? (rel.target ? modelNamed(rel.target.split(".").at(-1)!, rel.node) : null) };
  if (columnsOf(model).some((c) => c.key === key)) return { target: null };
  return null;
}

/** `[User.addresses, Address.email]` for the path `addresses.email` from User, or the step it can't follow. */
function resolvePath(root: SgNode, from: Model, path: string[], imports: Imports): { attrs: string[] } | { error: string } {
  const attrs: string[] = [];
  let model: Model | null = from;
  for (const key of path) {
    if (!model) return { error: `\`${key}\` follows a column, not a relationship` };
    const attr = attributeOf(model, key);
    if (!attr) return { error: `${model.name} has no mapped \`${key}\` this migration can see` };
    attrs.push(`${classNameIn(root, model, imports)}.${key}`);
    model = attr.target;
  }
  return { attrs };
}

/** The mapped class an option's path starts from: the query or select it is passed to. */
function entityFor(option: LoaderOption, queries: Query[]): Model | null {
  const { modelOf } = sa1();
  if (option.parentNode) {
    const parentPath = argumentNodes(option.parentNode).at(-1);
    const attr = parentPath ? unwrap(parentPath) : null;
    if (!attr?.is("attribute")) return null;
    const owner = modelOf(attr.field("object")!);
    const step = owner ? attributeOf(owner, attr.field("attribute")!.text()) : null;
    return step?.target ?? null;
  }
  const list = option.node.parent();
  const call = list?.parent();
  if (!list?.is("argument_list") || !call?.is("call") || methodName(call) !== "options") return null;
  const query = queries.find((q) => q.chain.some((c) => c.node.id() === call.id()));
  const first = query?.entityNodes[0] ?? (call ? baseSelectEntity(call) : null);
  return first ? modelOf(unwrap(first)) : null;
}

/** `select(User).where(...).options(...)`: the first thing selected. */
function baseSelectEntity(call: SgNode): SgNode | null {
  let n: SgNode | null = receiverOf(call);
  while (n && unwrap(n).is("call")) {
    const c = unwrap(n);
    const fn = c.field("function");
    if (fn?.is("identifier") && fn.text() === "select" || (fn?.is("attribute") && fn.field("attribute")?.text() === "select" && sa1().apiOf(fn))) return argumentNodes(c)[0] ?? null;
    n = receiverOf(c);
  }
  return null;
}

/**
 * ORM code, in 2.0 form:
 *
 * - loader options with string paths → class attributes:
 *   `joinedload("addresses.email")` on a User query →
 *   `defaultload(User.addresses).joinedload(Address.email)`, as 1.x read it
 * - `joinedload_all(...)` and the other `*_all` loaders → a chain of the plain loader
 * - `query.join("addresses")` → `query.join(User.addresses)`
 * - `session.query(User).get(5)` → `session.get(User, 5)` (with `options=[...]` when the query had options)
 * - a row read by name: `row["email"]` → `row._mapping["email"]`;
 *   `row.keys()`, `.items()`, `.values()`, `dict(row)`, `"email" in row` likewise
 *
 * Leaves, with a message: paths through attributes the model can't see, and
 * Query methods 2.0 removed (`from_self`, `select_entity_from`, `values`...).
 */
export function migrateOrm(root: SgNode): Rewrite {
  const out = empty();
  const model = sa1();
  const imports = importer(root);
  const queries = model.findQueries(root);

  // `from sqlalchemy.orm import joinedload_all` → `joinedload` (or dropped, when the file imports joinedload).
  const allImports = new Map<string, string>();
  for (const stmt of root.findAll({ rule: { kind: "import_from_statement" } })) {
    if (!/^sqlalchemy(\.orm)?$/.test(stmt.field("module_name")?.text() ?? "")) continue;
    const names = stmt.children().filter((c) => c.is("dotted_name") && c.id() !== stmt.field("module_name")!.id());
    const plain = new Set(names.map((n) => n.text()));
    for (const item of names) {
      const base = ALL_LOADERS[item.text()];
      if (!base) continue;
      allImports.set(item.text(), base);
      const imported = plain.has(base) || root.findAll({ rule: { kind: "import_from_statement" } }).some((o) => o.id() !== stmt.id() && o.children().some((c) => c.is("dotted_name") && c.text() === base));
      if (imported) out.edits.push(remove(item));
      else {
        out.edits.push(replace(item, base));
        plain.add(base);
      }
    }
  }

  for (const option of model.findLoaderOptions(root)) {
    const all = ALL_LOADERS[option.api] ?? null;
    if (!option.stringPaths && !all) continue;
    const fn = option.node.field("function")!;
    const name = (api: string) => {
      if (option.parentNode) return api;
      if (fn.is("attribute") && fn.field("attribute")!.text() === option.api) return `${fn.field("object")!.text()}.${api}`;
      if (fn.is("identifier") && allImports.get(fn.text()) === api) return api;
      if (fn.is("identifier") && fn.text() === api) return api;
      return imports.name("sqlalchemy.orm", api);
    };
    const { hole, values } = holes();
    const head = option.parentNode ? `${hole(option.parentNode)}.` : "";
    if (!option.stringPaths) {
      // joinedload_all(User.addresses, Address.email) → joinedload(User.addresses).joinedload(Address.email)
      const loader = all!;
      const parts = option.pathNodes.map((p, i) => `${i === 0 ? name(loader) : loader}(${hole(p)})`);
      out.edits.push(replace(option.node, code(head + parts.join("."), values)));
      continue;
    }
    const entity = entityFor(option, queries);
    const path = option.stringPaths.flatMap((p) => p.split("."));
    if (!entity) {
      out.left.push(`${where(option.node)}: \`${option.node.text()}\` names attributes by string, which 2.0 doesn't take, and the class it starts from isn't clear here; write \`Class.attribute\``);
      continue;
    }
    const resolved = resolvePath(root, entity, path, imports);
    if ("error" in resolved) {
      out.left.push(`${where(option.node)}: \`${option.node.text()}\` names attributes by string, which 2.0 doesn't take; ${resolved.error}`);
      continue;
    }
    const loader = all ?? option.api;
    // Column options (load_only, defer, undefer) take all their attributes at once.
    if (!all && ["load_only", "defer", "undefer", "undefer_group"].includes(loader)) {
      const attrs = option.stringPaths.map((p) => resolvePath(root, entity, p.split("."), imports));
      if (attrs.some((a) => "error" in a)) {
        out.left.push(`${where(option.node)}: \`${option.node.text()}\` names attributes by string, which 2.0 doesn't take`);
        continue;
      }
      const flat = attrs.map((a) => (a as { attrs: string[] }).attrs);
      if (flat.some((a) => a.length > 1)) {
        out.left.push(`${where(option.node)}: \`${option.node.text()}\` names a column through a relationship; write \`defaultload(...).${loader}(...)\``);
        continue;
      }
      out.edits.push(replace(option.node, code(`${head}${option.parentNode ? loader : name(loader)}(${flat.map((a) => a[0]).join(", ")})`, values)));
      continue;
    }
    const steps = resolved.attrs.map((attr, i) => {
      const api = all || i === resolved.attrs.length - 1 ? loader : "defaultload";
      return `${i === 0 ? (option.parentNode ? api : name(api)) : api}(${attr})`;
    });
    out.edits.push(replace(option.node, code(head + steps.join("."), values)));
  }

  for (const query of queries) {
    const entityNode = query.entityNodes[0];
    const entity = entityNode ? model.modelOf(unwrap(entityNode)) : null;
    for (const link of query.chain) {
      const removed = REMOVED_QUERY_METHODS[link.method];
      if (removed) out.left.push(`${where(link.node)}: \`Query.${link.method}()\` is removed in 2.0; ${removed}`);
      if ((link.method === "join" || link.method === "outerjoin") && link.args.length && link.args.every((a) => literalText(a) !== null && unwrap(a).is("string"))) {
        if (!entity) {
          out.left.push(`${where(link.node)}: \`.${link.method}(${link.args.map((a) => a.text()).join(", ")})\` joins by string, which 2.0 doesn't take; write \`Class.relationship\``);
          continue;
        }
        const resolved = resolvePath(root, entity, link.args.flatMap((a) => literalText(a)!.split(".")), imports);
        if ("error" in resolved) {
          out.left.push(`${where(link.node)}: \`.${link.method}()\` joins by string, which 2.0 doesn't take; ${resolved.error}`);
          continue;
        }
        const receiver = receiverOf(link.node)!;
        const kw = argumentNodes(link.node).filter((a) => a.is("keyword_argument"));
        const { hole, values } = holes();
        const joins = resolved.attrs.map((attr, i) => `.${link.method}(${attr}${i === resolved.attrs.length - 1 && kw.length ? `, ${kw.map(hole).join(", ")}` : ""})`).join("");
        out.edits.push(replace(link.node, code(`${hole(receiver)}${joins}`, values)));
      }
    }
    if (query.terminal === "get") {
      const before = query.chain.slice(0, -1);
      if (!entity || query.entityNodes.length !== 1 || before.some((c) => c.method !== "options")) {
        out.left.push(`${where(query.node)}: \`Query.get()\` is legacy in 2.0; use \`session.get(Class, id)\``);
        continue;
      }
      const { hole, values } = holes();
      const id = argumentNodes(query.chain.at(-1)!.node).map(hole).join(", ");
      const options = before.flatMap((c) => argumentNodes(c.node)).map(hole);
      const opts = options.length ? `, options=[${options.join(", ")}]` : "";
      out.edits.push(replace(query.node, code(`${hole(query.sessionNode)}.get(${hole(entityNode!)}, ${id}${opts})`, values)));
    }
  }

  const isRow = (n: SgNode | null | undefined) => !!n && model.holdsOf(n) === "row";
  for (const sub of root.findAll({ rule: { kind: "subscript" } })) {
    const value = sub.field("value");
    const key = sub.field("subscript");
    if (!value || !key || !isRow(value)) continue;
    const k = unwrap(key);
    if (k.is("integer") || k.is("slice") || k.is("unary_operator")) continue;
    out.edits.push(replace(value, code("$R._mapping", { R: value })));
  }
  for (const call of root.findAll({ rule: { kind: "call" } })) {
    const method = methodName(call);
    const receiver = receiverOf(call);
    if (receiver && ["keys", "items", "values", "has_key"].includes(method!) && isRow(receiver)) {
      out.edits.push(replace(receiver, code("$R._mapping", { R: receiver })));
      continue;
    }
    const fn = call.field("function");
    const args = argumentNodes(call);
    if (fn?.is("identifier") && fn.text() === "dict" && args.length === 1 && isRow(args[0])) out.edits.push(replace(args[0]!, code("$R._mapping", { R: args[0]! })));
  }
  for (const cmp of root.findAll({ rule: { kind: "comparison_operator" } })) {
    const parts = cmp.children();
    const op = parts.find((c) => c.text() === "in" || c.text() === "not in");
    const right = cmp.children().filter((c) => c.isNamed()).at(-1);
    if (!op || !right || !isRow(right)) continue;
    const left = cmp.children().find((c) => c.isNamed());
    if (left && literalText(left) !== null) out.edits.push(replace(right, code("$R._mapping", { R: right })));
  }
  migrateAnnotations(root, imports, out);
  out.edits.unshift(...imports.edits);
  return out;
}

/** ORM constructs whose class attribute 2.0 reads the annotation of, which must then be `Mapped[...]`. */
export const ANNOTATED_CONSTRUCTS = new Set(["relationship", "relation", "column_property", "deferred", "synonym", "composite", "query_expression", "dynamic_loader", "backref"]);

/** Annotations 2.0 reads as they are. */
const ORM_ANNOTATION = /^["']?(\w+\.)*(Mapped|WriteOnlyMapped|DynamicMapped|ClassVar|Final)\b/;

/**
 * In a mapped class, `items: list[Item] = relationship(...)` →
 * `items: Mapped[list[Item]] = relationship(...)`. 1.x ignored the
 * annotation; 2.0 reads it and refuses one that isn't `Mapped[...]`. A
 * `Column(...)` keeps its annotation (2.0 accepts it), and so does anything
 * that isn't mapped. An annotation with no value (`total: int`) gets the class
 * `__allow_unmapped__ = True`, which keeps 1.x's reading of it.
 */
function migrateAnnotations(root: SgNode, imports: Imports, out: Rewrite) {
  const model = sa1();
  for (const m of model.findModels(root)) {
    if (m.kind === "base") continue;
    const body = m.node.field("body");
    if (!body) continue;
    let bare: SgNode | null = null;
    for (const stmt of body.children().filter((c) => c.is("expression_statement"))) {
      const assignment = stmt.children().find((c) => c.is("assignment"));
      const type = assignment?.field("type");
      if (!assignment || !type || ORM_ANNOTATION.test(type.text())) continue;
      const value = assignment.field("right");
      if (!value) {
        bare ??= stmt;
        continue;
      }
      const call = unwrap(value);
      const api = call.is("call") ? model.apiOf(call.field("function")!) : null;
      if (!api || !ANNOTATED_CONSTRUCTS.has(api.name)) continue;
      // A template hole takes expressions, and `list[User]` here is a `generic_type`, so the annotation goes in as text.
      out.edits.push(replace(type, `${imports.name("sqlalchemy.orm", "Mapped")}[${type.text()}]`));
    }
    if (bare && !body.children().some((c) => /^__allow_unmapped__\s*=/.test(c.text()))) {
      const first = body.children().find((c) => c.isNamed() && !c.is("comment"))!;
      out.edits.push(insertBefore(first, "__allow_unmapped__ = True"));
    }
  }
}
