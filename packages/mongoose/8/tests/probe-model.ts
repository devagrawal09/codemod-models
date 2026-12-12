import { parse } from "codemod/ast-grep";
import type { WorkflowFile } from "codemod/workflow";
import { inspect, editSchemaStrictQuery } from "../src/index.ts";
export default function output(file: WorkflowFile) {
  const root = parse(file);
  const opts = { semanticLanguage: "javascript" as const };
  const {
    bindings,
    schemas,
    models,
    indexes,
    hooks,
    connections,
    settings,
    queries,
  } = inspect(root, opts);
  return {
    bindings: bindings.map((b) => [b.name, b.role, b.location.line]),
    schemas: schemas.map((s) => [
      s.name,
      s.fields.map((f) => [f.name, f.indexed, f.location.line]),
      s.strict ?? null,
      s.strictQuery ?? null,
      s.opaque,
      s.location.line,
    ]),
    models: models.map((m) => [
      m.name,
      m.collectionModel ?? null,
      m.schema ?? null,
      m.connection ?? null,
      m.location.line,
    ]),
    indexes: indexes.map((i) => [i.schema, i.fields, i.location.line]),
    hooks: hooks.map((h) => [
      h.schema,
      h.phase,
      h.event ?? null,
      h.location.line,
    ]),
    connections: connections.map((c) => [
      c.method,
      c.name ?? null,
      c.location.line,
    ]),
    settings: settings.map((s) => [
      s.key ?? null,
      s.value ?? null,
      s.location.line,
    ]),
    queries: queries.map((q) => [
      q.model,
      q.method,
      q.origin,
      q.form,
      q.fields ?? null,
      q.location.line,
    ]),
    edits: schemas
      .filter((s) => s.name === "LocalEdit")
      .map((s) => {
        const e = editSchemaStrictQuery(s, true);
        return e ? root.root().commitEdits([e]) : null;
      }),
  };
}
