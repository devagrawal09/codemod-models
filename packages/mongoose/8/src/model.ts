import { insertBefore, remove } from "codemod/ast-edit";
import type { Edit, SgNode, SgRoot } from "codemod/ast-grep";
import { symbols, type AnalysisLanguage } from "codemod/semantic";
export type Node = SgNode;
export type Location = {
  path: string;
  start: number;
  end: number;
  line: number;
  column: number;
};
export type Located = { node: Node; location: Location };
export type FieldFact = Located & {
  name: string;
  options?: Node;
  indexed: boolean;
};
export type IndexFact = Located & {
  schema: string;
  fields: string[];
  options?: Node;
};
export type HookFact = Located & {
  schema: string;
  phase: "pre" | "post";
  event?: string;
  handler?: Node;
};
export type SchemaFact = Located & {
  name: string;
  definition?: Node;
  options?: Node;
  fields: FieldFact[];
  strict?: string;
  strictQuery?: string;
  opaque: boolean;
};
export type ModelFact = Located & {
  name: string;
  collectionModel?: string;
  schema?: string;
  connection?: string;
  binding: Node;
  inferred?: boolean;
};
export type BindingFact = Located & {
  name: string;
  role: "mongoose" | "Schema" | "model" | "connect" | "createConnection";
};
export type ConnectionFact = Located & {
  name?: string;
  method: "connect" | "createConnection" | "disconnect" | "openUri" | "close";
  args: Node[];
};
export type SettingFact = Located & { key?: string; value?: string };
export type QueryFact = Located & {
  receiver: string;
  receiverNode: Node;
  receiverKind: "model" | "document";
  model: string;
  modelRef?: Located;
  method: string;
  methodNode: Node;
  origin: string;
  args: Node[];
  form: "call" | "await" | "exec" | "chain";
  fields?: string[];
};
export type MongooseFacts = {
  bindings: BindingFact[];
  schemas: SchemaFact[];
  models: ModelFact[];
  indexes: IndexFact[];
  hooks: HookFact[];
  connections: ConnectionFact[];
  settings: SettingFact[];
  queries: QueryFact[];
};
export type InspectOptions = { semanticLanguage?: AnalysisLanguage };
export const major = 8 as const;
export const named = (node?: Node | null): Node[] =>
  node?.children().filter((n) => n.isNamed() && n.kind() !== "comment") ?? [];
const walk = (n: Node): Node[] => {
  const all = [n];
  for (let i = 0; i < all.length; i++) all.push(...named(all[i]));
  return all;
};
const same = (a?: Node | null, b?: Node | null): boolean =>
  !!a &&
  !!b &&
  a.range().start.index === b.range().start.index &&
  a.range().end.index === b.range().end.index;
const within = (n: Node, outer: Node): boolean =>
  n.range().start.index >= outer.range().start.index &&
  n.range().end.index <= outer.range().end.index;
const text = (n?: Node | null): string | undefined => n?.text();
const string = (n?: Node | null): string | undefined => {
  const s = text(n);
  return n?.kind() === "string" && s && /^(['"])[^\\\n\r]*\1$/.test(s)
    ? s.slice(1, -1)
    : undefined;
};
export const propertyName = (n?: Node | null): string | undefined =>
  string(n) ??
  (n &&
  [
    "identifier",
    "property_identifier",
    "shorthand_property_identifier",
    "shorthand_property_identifier_pattern",
  ].includes(n.kind())
    ? n.text()
    : undefined);
export const objectProperty = (
  n: Node | undefined,
  key: string,
): Node | undefined =>
  n?.kind() === "object"
    ? (named(n)
        .find(
          (p) => p.kind() === "pair" && propertyName(p.field("key")) === key,
        )
        ?.field("value") ?? undefined)
    : undefined;
const objectFields = (n?: Node): string[] | undefined => {
  if (n?.kind() !== "object") return;
  const xs = named(n).map((p) =>
    p.kind() === "pair"
      ? propertyName(p.field("key"))
      : p.kind() === "shorthand_property_identifier"
        ? p.text()
        : undefined,
  );
  return xs.every((k): k is string => !!k) ? xs : undefined;
};
const asLocated = (node: Node, path: string): Located => {
  const { start, end } = node.range();
  return {
    node,
    location: {
      path,
      start: start.index,
      end: end.index,
      line: start.line + 1,
      column: start.column + 1,
    },
  };
};
const callKinds = new Set(["call_expression", "new_expression"]);
const fnKinds = new Set([
  "function_declaration",
  "function_expression",
  "arrow_function",
  "method_definition",
  "generator_function",
  "generator_function_declaration",
]);
const queryMethods = new Set(
  "find findOne findById findOneAndUpdate findByIdAndUpdate findOneAndReplace findOneAndDelete findByIdAndDelete updateOne updateMany replaceOne deleteOne deleteMany countDocuments estimatedDocumentCount distinct exists aggregate create insertMany bulkWrite bulkSave".split(
    " ",
  ),
);
const chainMethods = new Set(
  "exec where equals sort select lean limit skip populate hint session collate maxTimeMS setOptions regex gt gte lt lte in nin ne size all elemMatch cursor explain then catch finally".split(
    " ",
  ),
);
const documentMethods = new Set("save deleteOne updateOne validate".split(" "));
const link = (n: Node): { from: Node; method: Node } | undefined => {
  const f = n.field("function") ?? n.field("constructor"),
    m = f?.field("property"),
    from = f?.field("object");
  return f?.kind() === "member_expression" &&
    from &&
    m &&
    m.kind() === "property_identifier" &&
    !f.children().some((c) => c.kind() === "optional_chain") &&
    !n.children().some((c) => c.kind() === "optional_chain")
    ? { from, method: m }
    : undefined;
};
const variable = (n: Node): Node | undefined =>
  n.parent()?.kind() === "variable_declarator" &&
  same(n.parent()?.field("value"), n) &&
  n.parent()?.field("name")?.kind() === "identifier"
    ? (n.parent()?.field("name") ?? undefined)
    : undefined;
const declConst = (n: Node): boolean =>
  !!n
    .parent()
    ?.children()
    .some((x) => x.kind() === "const");
export function inspect(
  root: SgRoot,
  options: InspectOptions = {},
): MongooseFacts {
  const ast = root.root(),
    path = root.relativeFilename(),
    nodes = walk(ast),
    top = named(ast);
  const f: MongooseFacts = {
    bindings: [],
    schemas: [],
    models: [],
    indexes: [],
    hooks: [],
    connections: [],
    settings: [],
    queries: [],
  };
  const at = (n: Node) => asLocated(n, path);
  const shadowed = new Set<string>();
  const byRole = new Map<string, BindingFact>(),
    schemas = new Map<string, SchemaFact>();
  const modelMap = new Map<string, ModelFact>(),
    connections = new Set<string>(),
    documents = new Map<string, string>();
  const idCounts = new Map<string, number>();
  const declarations = new Map<string, Node[]>(),
    writeNames = new Set<string>(),
    writeCount = new Map<string, number>();
  const saveDecl = (n?: Node | null) => {
    if (!n) return;
    for (const d of walk(n).filter(
      (x) =>
        x.kind() === "identifier" ||
        x.kind() === "shorthand_property_identifier_pattern",
    )) {
      const a = declarations.get(d.text()) ?? [];
      a.push(d);
      declarations.set(d.text(), a);
    }
  };
  for (const n of nodes) {
    if (n.kind() === "identifier")
      idCounts.set(n.text(), (idCounts.get(n.text()) ?? 0) + 1);
    if (n.kind() === "variable_declarator") saveDecl(n.field("name"));
    if (fnKinds.has(n.kind())) {
      saveDecl(n.field("name"));
      const p = n.field("parameters") ?? n.field("parameter");
      for (const x of p?.kind() === "identifier" ? [p] : named(p)) {
        saveDecl(
          x.field("pattern") ??
            (x.kind() === "assignment_pattern" ? x.field("left") : x),
        );
      }
    }
    if (
      [
        "assignment_expression",
        "augmented_assignment_expression",
        "update_expression",
      ].includes(n.kind())
    ) {
      const a = n.field("left") ?? n.field("argument");
      if (a?.kind() === "identifier") {
        writeNames.add(a.text());
        writeCount.set(a.text(), (writeCount.get(a.text()) ?? 0) + 1);
      }
    }
    if (n.kind() === "catch_clause" || n.kind() === "class_declaration")
      saveDecl(n.field("parameter") ?? n.field("name"));
  }
  const remember = (n: Node | undefined, role: BindingFact["role"]) => {
    if (
      !n ||
      !["identifier", "shorthand_property_identifier_pattern"].includes(
        n.kind(),
      )
    )
      return;
    const fact = { ...at(n), name: n.text(), role };
    f.bindings.push(fact);
    if (
      !shadowed.has(fact.name) &&
      !byRole.has(fact.name) &&
      !writeNames.has(fact.name) &&
      (declarations.get(fact.name) ?? []).every((x) => same(x, n))
    )
      byRole.set(fact.name, fact);
    else {
      byRole.delete(fact.name);
      shadowed.add(fact.name);
    }
  };
  const roles = new Set(["Schema", "model", "connect", "createConnection"]);
  for (const n of top) {
    if (
      n.kind() === "import_statement" &&
      string(n.field("source")) === "mongoose" &&
      !n.children().some((x) => x.kind() === "type")
    ) {
      const c = named(n).find((x) => x.kind() === "import_clause");
      for (const e of named(c)) {
        if (e.kind() === "identifier") remember(e, "mongoose");
        if (e.kind() === "namespace_import") remember(named(e)[0], "mongoose");
        if (e.kind() === "named_imports")
          for (const s of named(e)) {
            const key = s.field("name")?.text();
            if (s.children().some((x) => x.kind() === "type")) continue;
            if (key === "default" || roles.has(key ?? ""))
              remember(
                s.field("alias") ?? s.field("name") ?? undefined,
                key === "default" ? "mongoose" : (key as BindingFact["role"]),
              );
          }
      }
    }
    if (
      ["lexical_declaration", "variable_declaration"].includes(n.kind()) &&
      !declarations.has("require")
    )
      for (const d of named(n)) {
        if (d.kind() !== "variable_declarator") continue;
        const v = d.field("value"),
          lhs = d.field("name");
        if (
          v?.kind() !== "call_expression" ||
          v.field("function")?.text() !== "require" ||
          string(named(v.field("arguments"))[0]) !== "mongoose"
        )
          continue;
        if (lhs?.kind() === "identifier") remember(lhs, "mongoose");
        else if (lhs?.kind() === "object_pattern")
          for (const p of named(lhs)) {
            const k = propertyName(p.field("key") ?? p);
            if (!roles.has(k ?? "")) continue;
            remember(p.field("value") ?? p, k as BindingFact["role"]);
          }
      }
  }
  const isolated = (id: Node) =>
    !writeNames.has(id.text()) &&
    (declarations.get(id.text()) ?? []).length === 1;
  const assigned = (n: Node): Node | undefined => {
    const assignment = n.parent(),
      lhs = assignment?.field("left");
    if (
      assignment?.kind() !== "assignment_expression" ||
      !same(assignment.field("right"), n) ||
      lhs?.kind() !== "identifier" ||
      declarations.get(lhs.text())?.length !== 1 ||
      writeCount.get(lhs.text()) !== 1
    )
      return;
    const decl = declarations.get(lhs.text())![0].parent();
    return decl?.kind() === "variable_declarator" && !decl.field("value")
      ? lhs
      : undefined;
  };
  for (const d of top.flatMap((s) =>
    s.kind() === "lexical_declaration" ? named(s) : [],
  )) {
    const id = d.field("name"),
      v = d.field("value");
    if (
      id?.kind() === "object_pattern" &&
      declConst(d) &&
      v?.kind() === "identifier" &&
      byRole.get(v.text())?.role === "mongoose"
    ) {
      for (const p of named(id)) {
        const key = propertyName(p.field("key") ?? p);
        if (roles.has(key ?? ""))
          remember(p.field("value") ?? p, key as BindingFact["role"]);
      }
      continue;
    }
    if (
      id?.kind() !== "identifier" ||
      !declConst(d) ||
      !isolated(id) ||
      v?.kind() !== "member_expression"
    )
      continue;
    const object = v.field("object"),
      role = v.field("property")?.text();
    if (
      object?.kind() === "identifier" &&
      byRole.get(object.text())?.role === "mongoose" &&
      roles.has(role ?? "")
    )
      remember(id, role as BindingFact["role"]);
  }
  const role = (n: Node, kind: BindingFact["role"]): boolean => {
    const callee = n.field("function") ?? n.field("constructor");
    const l = link(n);
    return (
      (callee?.kind() === "identifier" &&
        byRole.get(callee.text())?.role === kind) ||
      (!!l &&
        l.from.kind() === "identifier" &&
        byRole.get(l.from.text())?.role === "mongoose" &&
        l.method.text() === kind)
    );
  };
  /** Process declarations before chained calls; imports need not precede uses. */
  for (const n of nodes.filter((n) => callKinds.has(n.kind()))) {
    const args = named(n.field("arguments")),
      id = variable(n),
      assignment = assigned(n);
    if (role(n, "Schema")) {
      const def = args[0],
        opts = args[1],
        name = id?.text() ?? "",
        fields: FieldFact[] = [];
      function fieldsOf(node: Node | undefined, prefix = "", depth = 0): void {
        if (node?.kind() !== "object" || depth > 12) return;
        for (const p of named(node)) {
          const k = propertyName(p.field("key") ?? p),
            v = p.field("value");
          if (!k || !v || p.kind() !== "pair") continue;
          const full = prefix + k,
            type = objectProperty(v, "type"),
            array =
              v.kind() === "array" ? v : type?.kind() === "array" ? type : undefined,
            elementType = named(array)[0],
            indexed = [
              v,
              objectProperty(elementType, "type") ? elementType : undefined,
            ].some((descriptor) =>
              ["index", "unique", "sparse"].some((key) => {
                const val = objectProperty(descriptor, key);
                return !!val && val.text() !== "false";
              }),
            );
          if (v.kind() === "object" && !type && objectFields(v))
            fieldsOf(v, full + ".", depth + 1);
          else
            fields.push({
              ...at(p),
              name: full,
              options: v.kind() === "object" ? v : undefined,
              indexed,
            });
        }
      }
      fieldsOf(def);
      const fact = {
        ...at(n),
        name,
        definition: def,
        options: opts,
        fields,
        strict: text(objectProperty(opts, "strict")),
        strictQuery: text(objectProperty(opts, "strictQuery")),
        opaque: !objectFields(def) || (!!opts && !objectFields(opts)),
      };
      f.schemas.push(fact);
      if (id && isolated(id) && declConst(id.parent()!))
        schemas.set(name, fact);
    }
    if (role(n, "connect") || role(n, "createConnection")) {
      const method = role(n, "createConnection")
        ? "createConnection"
        : "connect";
      f.connections.push({
        ...at(n),
        name: (id ?? assignment)?.text(),
        method,
        args,
      });
      if (method === "createConnection") {
        if (id && isolated(id) && declConst(id.parent()!))
          connections.add(id.text());
        if (assignment) connections.add(assignment.text());
      }
    }
  }
  for (const n of nodes.filter((n) => callKinds.has(n.kind()))) {
    const args = named(n.field("arguments")),
      l = link(n),
      declared = variable(n),
      assignment = assigned(n),
      id = declared ?? assignment;
    const c = l?.from.kind() === "identifier" ? l.from.text() : undefined,
      m = l?.method.text();
    if (role(n, "model") || (c && m === "model" && connections.has(c))) {
      if (id && (assignment || (isolated(id) && declConst(id.parent()!)))) {
        let schema = text(args[1]);
        if (args[1] && !schemas.has(schema ?? "")) {
          const inline = f.schemas.find((s) => same(s.node, args[1]));
          if (inline) {
            schema = "(inline:" + inline.location.start + ")";
            inline.name = schema;
            schemas.set(schema, inline);
          }
        }
        const fact = {
          ...at(n),
          name: id.text(),
          collectionModel: string(args[0]),
          schema,
          connection: c && connections.has(c) ? c : undefined,
          binding: id,
          inferred: !!assignment,
        };
        f.models.push(fact);
        modelMap.set(fact.name, fact);
      }
    }
    if (c && connections.has(c) && (m === "openUri" || m === "close"))
      f.connections.push({ ...at(n), name: c, method: m, args });
    if (c && byRole.get(c)?.role === "mongoose") {
      if (m === "disconnect")
        f.connections.push({ ...at(n), name: c, method: m, args });
      if (m === "set")
        f.settings.push({
          ...at(n),
          key: string(args[0]),
          value: text(args[1]),
        });
    }
    if (c && schemas.has(c)) {
      if (m === "index")
        f.indexes.push({
          ...at(n),
          schema: c,
          fields: objectFields(args[0]) ?? [],
          options: args[1],
        });
      if (m === "pre" || m === "post")
        f.hooks.push({
          ...at(n),
          schema: c,
          phase: m,
          event: string(args[0]),
          handler: args.at(-1),
        });
      if (
        m === "add" ||
        m === "plugin" ||
        m === "loadClass" ||
        m === "path" ||
        m === "set"
      )
        schemas.get(c)!.opaque = true;
    }
  }
  for (const n of nodes.filter((n) => n.kind() === "new_expression")) {
    const id = variable(n),
      c = n.field("constructor")?.text();
    if (id && isolated(id) && declConst(id.parent()!) && c && modelMap.has(c))
      documents.set(id.text(), c);
  }
  const queryMap = new Map<number, QueryFact>();
  const readImport = (ref: Node): Located | undefined => {
    if (
      !options.semanticLanguage ||
      writeNames.has(ref.text()) ||
      declarations.has(ref.text())
    )
      return;
    try {
      const down = symbols(options.semanticLanguage).definition.get(ref) ?? [];
      if (down.length !== 1) return;
      for (const edge of down) {
        let n: Node | null = edge.node,
          cur: Node | null = n;
        while (cur && cur.kind() !== "variable_declarator") cur = cur.parent();
        const value = cur?.field("value");
        if (!cur || value?.kind() !== "call_expression") continue;
        let foreign: Node | null = cur;
        while (foreign?.parent()) foreign = foreign.parent();
        const own = named(foreign);
        const call = link(value),
          direct = value.field("function");
        if (
          !own.some((i) => {
            if (
              i.kind() !== "import_statement" ||
              string(i.field("source")) !== "mongoose"
            )
              return false;
            const cl = named(i).find((x) => x.kind() === "import_clause");
            return (
              (call?.method.text() === "model" &&
                named(cl).some(
                  (h) =>
                    (h.kind() === "identifier"
                      ? h
                      : h.kind() === "namespace_import"
                        ? named(h)[0]
                        : undefined
                    )?.text() === call.from.text(),
                )) ||
              walk(cl ?? i).some(
                (h) =>
                  h.kind() === "import_specifier" &&
                  h.field("name")?.text() === "model" &&
                  (h.field("alias") ?? h.field("name"))?.text() ===
                    direct?.text(),
              )
            );
          })
        )
          continue;
        return asLocated(cur, cur.getRoot().relativeFilename());
      }
    } catch {
      /** The semantic provider may not be enabled. */
    }
    return;
  };
  /** Children are seen before their outer chain uses. */
  for (const n of [...nodes]
    .reverse()
    .filter((n) => n.kind() === "call_expression")) {
    const l = link(n);
    if (!l) continue;
    const method = l.method.text(),
      receiver = l.from.text(),
      name = receiver,
      args = named(n.field("arguments"));
    const inner = queryMap.get(l.from.range().start.index);
    const direct = l.from.kind() === "identifier";
    const localModel = direct && modelMap.has(name),
      doc = direct && documents.get(name);
    const foreign =
      direct && !localModel && !doc && queryMethods.has(method)
        ? readImport(l.from)
        : undefined;
    if (
      !(
        inner &&
        same(inner.node, l.from) &&
        inner.receiverKind === "model" &&
        chainMethods.has(method)
      ) &&
      !(localModel && queryMethods.has(method)) &&
      !(doc && documentMethods.has(method)) &&
      !foreign
    )
      continue;
    const origin = inner?.origin ?? method;
    let fields = inner?.fields;
    if (
      !inner &&
      [
        "find",
        "findOne",
        "findOneAndUpdate",
        "findOneAndReplace",
        "findOneAndDelete",
        "deleteOne",
        "deleteMany",
        "updateOne",
        "updateMany",
        "replaceOne",
        "countDocuments",
        "exists",
      ].includes(method)
    )
      fields = objectFields(args[0]);
    if (
      !inner &&
      ["findById", "findByIdAndUpdate", "findByIdAndDelete"].includes(method) &&
      args.length
    )
      fields = ["_id"];
    if (inner && method === "where") {
      const k = string(args[0]);
      fields = k && fields ? [...new Set([...fields, k])] : undefined;
    }
    const directAwait = n.parent()?.kind() === "await_expression";
    const form =
      method === "exec"
        ? "exec"
        : inner
          ? "chain"
          : directAwait
            ? "await"
            : "call";
    const fact: QueryFact = {
      ...at(n),
      receiver: inner?.receiver ?? receiver,
      receiverNode: inner?.receiverNode ?? l.from,
      receiverKind: doc ? "document" : "model",
      model: inner?.model ?? (doc || name),
      modelRef:
        inner?.modelRef ??
        foreign ??
        (localModel && modelMap.get(name)
          ? at(modelMap.get(name)!.binding)
          : undefined),
      method,
      methodNode: l.method,
      origin,
      args,
      form,
      fields,
    };
    f.queries.push(fact);
    queryMap.set(n.range().start.index, fact);
  }
  f.queries.sort(
    (a, b) =>
      a.location.start - b.location.start || a.location.end - b.location.end,
  );
  return f;
}
/** Change a method token to a method recognized by this major; caller enforces semantic preconditions. */
export function editQueryMethod(
  query: Pick<QueryFact, "methodNode">,
  method: string,
): Edit {
  if (
    !queryMethods.has(method) &&
    !documentMethods.has(method) &&
    !chainMethods.has(method)
  )
    throw new Error("Unsupported Mongoose " + major + " method: " + method);
  return query.methodNode.replace(method);
}
/** Change or append one explicit schema-level strictQuery value in a static object. */
export function editSchemaStrictQuery(
  schema: SchemaFact,
  value: boolean,
): Edit | undefined {
  const existing = objectProperty(schema.options, "strictQuery");
  if (existing)
    return existing.text() === String(value)
      ? undefined
      : existing.replace(String(value));
  if (!schema.definition || schema.opaque) return;
  if (!schema.options) {
    return schema.definition.replace(
      schema.definition.text() + ", { strictQuery: " + value + " }",
    );
  }
  const suffix = schema.options.text().slice(1);
  return schema.options.replace(
    "{ strictQuery: " +
      value +
      (named(schema.options).length ? ", " : " ") +
      suffix,
  );
}
/** Construct a single source-local insertion without committing it. */
export function editReviewBefore(node: Node, message: string): Edit {
  if (/[\r\n]/.test(message) || message.includes("*/"))
    throw new Error("Expected a one-line review note");
  return insertBefore(node, "/* " + message + " */");
}
/** Replace a terminal legacy callback statement with an awaited Promise and isolated continuations.
 * The migration decides when changing the caller's timing is safe. Callback exceptions are not caught.
 */
export function editAwaitQuery(
  statement: Node,
  callText: string,
  callbackText: string,
  names: {
    callback: string;
    result: string;
    failure: string;
    error: string;
    caught: string;
  },
  typed = false,
): Edit {
  for (const name of Object.values(names))
    if (!/^[$A-Z_a-z][$\w]*$/.test(name))
      throw new Error("Invalid generated binding");
  const { callback, result, failure, error, caught } = names;
  const indent = " ".repeat(statement.range().start.column);
  const line = (value: string) => indent + "  " + value;
  const callbackBody = callbackText
    .split("\n")
    .map((part, i) => (i === 0 ? part : indent + part))
    .join("\n");
  return statement.replace(
    [
      "{",
      line(
        "const " +
          callback +
          (typed ? ": (...args: any[]) => unknown" : "") +
          " = " +
          callbackBody +
          ";",
      ),
      line("let " + result + ";"),
      line("let " + failure + " = false;"),
      line("let " + error + ";"),
      line("try { " + result + " = await " + callText + "; }"),
      line(
        "catch (" +
          caught +
          ") { " +
          failure +
          " = true; " +
          error +
          " = " +
          caught +
          "; }",
      ),
      line("if (" + failure + ") " + callback + "(" + error + ");"),
      line("else " + callback + "(null, " + result + ");"),
      indent + "}",
    ].join("\n"),
  );
}

/** Remove the final call argument and its separator without changing earlier arguments. */
export function editDropLastQueryArgument(
  query: Pick<QueryFact, "args">,
): Edit | undefined {
  const end = query.args.at(-1),
    previous = query.args.at(-2);
  if (!end || !previous) return;
  return remove(end);
}
