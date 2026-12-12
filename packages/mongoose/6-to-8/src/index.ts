import type { Edit, SgNode, SgRoot } from "codemod/ast-grep";
import {
  inspect,
  named,
  objectProperty,
  type InspectOptions,
  type Location,
  type QueryFact,
} from "@codemod-models/mongoose-6";
import {
  editAwaitQuery,
  editDropLastQueryArgument,
  editQueryMethod,
  editReviewBefore,
  editSchemaStrictQuery,
} from "@codemod-models/mongoose-8";
type N = SgNode;
export type MigrationOptions = InspectOptions & {
  /** Set only for a known v6 installation whose effective strictQuery equals each schema's strict. */
  assumeNoGlobalStrictQueryOverride?: boolean;
};
export type MigrationIssue = {
  location: Location;
  code: string;
  message: string;
};
export type MigrationPlan = { edits: Edit[]; issues: MigrationIssue[] };
const marker = "TODO(mongoose-6-to-8): ";
const removed = new Set([
  "update",
  "count",
  "findOneAndRemove",
  "findByIdAndRemove",
]);
const simple = new Set([
  "find",
  "findOne",
  "findById",
  "exec",
  "exists",
  "countDocuments",
  "deleteOne",
  "deleteMany",
  "create",
]);
const same = (a?: N | null, b?: N | null) =>
  !!a &&
  !!b &&
  a.range().start.index === b.range().start.index &&
  a.range().end.index === b.range().end.index;
const traverse = (n: N): N[] => {
  const a = [n];
  for (let i = 0; i < a.length; i++) a.push(...a[i].children());
  return a;
};
const functionKinds = new Set([
  "arrow_function",
  "function_expression",
  "function_declaration",
  "method_definition",
  "generator_function",
  "generator_function_declaration",
]);
const outerFunction = (node: N): N | undefined => {
  for (let n = node.parent(); n; n = n.parent())
    if (functionKinds.has(n.kind())) return n;
};
const isField = (n: N, key: string) =>
  n.kind() === "pair" &&
  [key, JSON.stringify(key), "'" + key + "'"].includes(
    n.field("key")?.text() ?? "",
  );
const literalObject = (n?: N) =>
  n?.kind() === "object" &&
  named(n).length > 0 &&
  named(n).every(
    (p) =>
      p.kind() === "pair" &&
      p.field("key")?.kind() !== "computed_property_name",
  );
const comments = (n: N) => traverse(n).some((x) => x.kind() === "comment");
export function planMigration(
  root: SgRoot,
  opts: MigrationOptions = {},
): MigrationPlan {
  const ast = root.root(),
    source = ast.text();
  const edits: Edit[] = [],
    issues: MigrationIssue[] = [];
  const facts = inspect(root, opts);
  const tokens = new Set(
    traverse(ast)
      .filter((n) => n.kind() === "identifier")
      .map((n) => n.text()),
  );
  const fresh = (base: string) => {
    let id = base,
      i = 0;
    while (tokens.has(id)) id = base + ++i;
    tokens.add(id);
    return id;
  };
  const notes = new Set<string>();
  const issue = (
    fact: { location: Location },
    code: string,
    message: string,
  ) => {
    issues.push({ location: fact.location, code, message });
    notes.add(message);
  };
  const explicitSettings = facts.settings.filter(
    (s) => s.key === "strictQuery",
  );
  const unknownSettings = facts.settings.some((s) => s.key === undefined);
  for (const schema of facts.schemas) {
    if (schema.strictQuery !== undefined || explicitSettings.length) continue;
    if (
      opts.assumeNoGlobalStrictQueryOverride &&
      !unknownSettings &&
      !schema.opaque &&
      (schema.strict === undefined || ["true", "false"].includes(schema.strict))
    ) {
      const edit = editSchemaStrictQuery(schema, schema.strict !== "false");
      if (edit) edits.push(edit);
    } else {
      const suffix =
        schema.strict === "false" ? " (this schema declares strict:false)" : "";
      issue(
        schema,
        "strict-query-default",
        "Review effective strictQuery: Mongoose 8 defaults to false; v6 inherited strict" +
          suffix +
          ". Set it explicitly after checking global overrides.",
      );
    }
  }
  const seen = new Set<string>();
  for (const q of facts.queries) {
    const identity = q.location.start + ":" + q.location.end;
    if (seen.has(identity)) continue;
    seen.add(identity);
    if (q.method === "mapReduce") {
      issue(q, "map-reduce", "Replace removed Model.mapReduce() with aggregation.");
      continue;
    }
    if (removed.has(q.method)) {
      issue(
        q,
        "removed-method",
        "Review removed query methods (update, count, findOneAndRemove, findByIdAndRemove) and their result contracts.",
      );
      continue;
    }
    if (q.method === "remove") {
      const parent = q.node.parent(),
        topAwait =
          parent?.kind() === "await_expression" &&
          parent.parent()?.kind() === "expression_statement";
      const schema = facts.schemas.find(
        (s) => s.name === facts.models.find((m) => m.name === q.model)?.schema,
      );
      const ownModel = facts.models.some(
        (m) => m.name === q.model && !m.inferred,
      );
      const hookRisk =
        !schema ||
        schema.opaque ||
        facts.hooks.some(
          (h) =>
            h.schema === schema.name &&
            (!h.event || h.event === "remove" || h.event === "deleteOne"),
        ) ||
        /\.\s*(?:plugin|discriminator)\s*\(/.test(source) ||
        /\.\s*(?:methods|statics)\b/.test(source);
      const options = q.args[1];
      const single =
        options?.kind() === "object" &&
        named(options).length === 1 &&
        isField(named(options)[0], "single") &&
        objectProperty(options, "single")?.text() === "true";
      if (
        topAwait &&
        ownModel &&
        !hookRisk &&
        !q.callback &&
        !comments(q.node) &&
        ((q.receiverKind === "document" && q.args.length === 0) ||
          (q.receiverKind === "model" &&
            q.origin === "remove" &&
            q.receiverNode.text() ===
              q.node.field("function")?.field("object")?.text() &&
            q.args.length === 2 &&
            literalObject(q.args[0]) &&
            q.fields?.every(
              (field) =>
                field === "_id" || schema?.fields.some((f) => f.name === field),
            ) &&
            single))
      ) {
        edits.push(editQueryMethod(q, "deleteOne"));
        if (single) {
          const optionEdit = editDropLastQueryArgument(q);
          if (optionEdit) edits.push(optionEdit);
        }
      } else
        issue(
          q,
          "remove",
          "Review remove(): model calls may delete many, and hooks or used results can change under deleteOne().",
        );
      continue;
    }
    if (q.receiverKind === "document" && q.method === "deleteOne") {
      const parent = q.node.parent();
      const result = parent?.kind() === "await_expression" ? parent : q.node;
      if (q.callback || result.parent()?.kind() !== "expression_statement") {
        issue(
          q,
          "document-delete-result",
          "Review the result of document.deleteOne(): Mongoose 8 returns a query that resolves to a DeleteResult, not the document.",
        );
        continue;
      }
    }
    if (!q.callback) {
      if (
        q.args.some(
          (a) =>
            a.kind() === "object" &&
            named(a).some(
              (k) => isField(k, "rawResult") || isField(k, "overwrite"),
            ),
        )
      )
        issue(
          q,
          "legacy-options",
          "Review rawResult/overwrite options against the Mongoose 8 result contract.",
        );
      continue;
    }
    if (q.method === "create" && q.args.length > 2) {
      issue(
        q,
        "create-callback",
        "Review create() callbacks with multiple arguments: Mongoose 6 can pass saved documents as separate callback arguments, not one array.",
      );
      continue;
    }
    const statement = q.node.parent(),
      block = statement?.parent(),
      fn = outerFunction(q.node);
    const direct =
      statement?.kind() === "expression_statement" &&
      same(named(statement)[0], q.node);
    const cb = q.callback,
      params = cb.field("parameters"),
      body = cb.field("body");
    const simpleParameters =
      !!params &&
      named(params).length === 2 &&
      named(params).every(
        (p) =>
          p.kind() === "identifier" ||
          (p.kind() === "required_parameter" &&
            (p.field("pattern") ?? named(p)[0])?.kind() === "identifier"),
      );
    const final =
      block?.kind() === "statement_block" &&
      same(named(block).at(-1), statement);
    /** Limit await to a terminal statement in the outer async function body; do not change synchronous call contracts. */
    const terminal =
      final &&
      !!fn &&
      same(fn.field("body"), block) &&
      fn.children().some((n) => n.kind() === "async");
    const argumentsNode = q.node.field("arguments"),
      call = q.node.field("function");
    if (
      !direct ||
      !terminal ||
      !statement ||
      !argumentsNode ||
      !call ||
      !simple.has(q.method) ||
      removed.has(q.origin) ||
      q.origin === "remove" ||
      cb.kind() !== "arrow_function" ||
      !simpleParameters ||
      body?.kind() !== "statement_block" ||
      cb.children().some((n) => n.kind() === "async") ||
      comments(q.node) ||
      q.args.some((a) => a.kind() === "spread_element") ||
      q.args.some(
        (a) =>
          a.kind() === "object" &&
          named(a).some(
            (k) => isField(k, "rawResult") || isField(k, "overwrite"),
          ),
      ) ||
      facts.queries.some(
        (child) =>
          child !== q &&
          child.callback &&
          child.location.start >= q.location.start &&
          child.location.end < q.location.end,
      )
    ) {
      issue(
        q,
        "callback",
        "Review callback-only calls that are not a terminal two-argument arrow callback in an already-async function; preserve scheduling and error handling.",
      );
      continue;
    }
    const code =
      call.text() +
      "(" +
      q.args
        .slice(0, -1)
        .map((a) => a.text())
        .join(", ") +
      ")";
    const typed = /\.[cm]?tsx?$/.test(root.relativeFilename());
    edits.push(
      editAwaitQuery(
        statement,
        code,
        cb.text(),
        {
          callback: fresh("mongooseCallback"),
          result: fresh("mongooseResult"),
          failure: fresh("mongooseFailed"),
          error: fresh("mongooseError"),
          caught: fresh("mongooseCaught"),
        },
        typed,
      ),
    );
  }
  for (const connection of facts.connections) {
    const last = connection.args.at(-1);
    const explicit =
      last && ["function_expression", "arrow_function"].includes(last.kind());
    const probable =
      last &&
      ["identifier", "member_expression"].includes(last.kind()) &&
      (connection.method === "close" ||
        connection.method === "disconnect" ||
        connection.args.length >= 3);
    if (explicit || probable)
      issue(
        connection,
        "connection-callback",
        "Review removed Mongoose connection callbacks; await connection setup/teardown in the owning async function.",
      );
  }
  if (facts.bindings.length) {
    const other = traverse(ast).find(
      (n) =>
        n.kind() === "member_expression" &&
        ["findOneAndRemove", "findByIdAndRemove"].includes(
          n.field("property")?.text() ?? "",
        ) &&
        !facts.queries.some((q) => same(q.methodNode, n.field("property"))),
    );
    if (other) {
      const { start, end } = other.range();
      issue(
        {
          location: {
            path: root.relativeFilename(),
            start: start.index,
            end: end.index,
            line: start.line + 1,
            column: start.column + 1,
          },
        },
        "opaque-removed-method",
        "Possible removed findOneAndRemove/findByIdAndRemove call on an unresolved model; review manually.",
      );
    }
  }
  for (const hook of facts.hooks) {
    const event = named(hook.node.field("arguments"))[0];
    if (
      hook.event === "remove" ||
      (event?.kind() === "array" &&
        named(event).some(
          (n) => n.kind() === "string" && /^(['"])remove\1$/.test(n.text()),
        ))
    )
      issue(
        hook,
        "remove-hook",
        "Review remove middleware and select document or query deleteOne hooks explicitly.",
      );
  }
  const missing = [...notes].filter((note) => !source.includes(note));
  if (missing.length) {
    const insert = named(ast).find(
      (n) =>
        n.kind() !== "hash_bang_line" &&
        !(
          n.kind() === "expression_statement" &&
          named(n)[0]?.kind() === "string"
        ),
    );
    if (insert)
      edits.push(editReviewBefore(insert, marker + missing.join(" ")));
  }
  return { edits: edits.sort((a, b) => a.startPos - b.startPos), issues };
}
export function migrateText(
  root: SgRoot,
  options: MigrationOptions = {},
): string | null {
  const { edits } = planMigration(root, options);
  return edits.length ? root.root().commitEdits(edits) : null;
}
