import { replace } from "codemod/ast-edit";
import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { orpc as orpc1 } from "@codemod-models/orpc-1";
import { errorStatusesProperty } from "./errors.ts";
import { argumentsOf, empty, insertAt, isFunction, note, objectArgument, propertiesOf, renameKey, unwrap, type Migration, type Property } from "./syntax.ts";

/** OpenAPI document fields oRPC 1 read at the top level of `generate`'s options; oRPC 2 takes them in `base`. */
const DOCUMENT_FIELDS = new Set(["info", "servers", "components", "security", "tags", "externalDocs", "paths", "webhooks", "jsonSchemaDialect"]);

/** The `new OpenAPIGenerator(...)` an expression is: the expression itself, or a const holding one. */
function generatorOf(node: SgNode, model: ReturnType<typeof orpc1>): SgNode | null {
  const target = unwrap(node);
  if (target.kind() === "new_expression") return model.apiOf(target.field("constructor"))?.name === "OpenAPIGenerator" ? target : null;
  if (target.kind() !== "identifier") return null;
  try {
    const file = target.getRoot().filename();
    const def = symbols(file.endsWith(".tsx") ? "tsx" : "typescript").definition.get(target)?.[0]?.node;
    const declarator = def && [def, ...def.ancestors()].find((n) => n.kind() === "variable_declarator");
    const value = declarator?.field("value");
    return value ? generatorOf(value, model) : null;
  } catch {
    return null;
  }
}

const indentOf = (node: SgNode): string => " ".repeat(node.range().start.column);

/** The indentation of the line `node` starts on. */
function lineIndent(node: SgNode): string {
  const text = node.getRoot().root().text();
  const start = text.lastIndexOf("\n", node.range().start.index - 1) + 1;
  return /^[ \t]*/.exec(text.slice(start))![0];
}

/** The text of a property, with `filter`, `exclude` and `customErrorResponseBodySchema` moved to oRPC 2's shapes. */
function migratedProperty(p: Property, hasFilter: boolean, manual: string[]): string {
  if (p.node.kind() !== "pair") return p.node.text();
  const value = unwrap(p.value);
  if (p.key === "exclude") {
    if (hasFilter) manual.push(note(p.node, "both exclude and filter are set; merge them into filter"));
    return `filter: (contract, path) => !(${value.text()})(contract, path)`;
  }
  if (p.key === "filter") {
    const params = value.kind() === "arrow_function" ? value.field("parameters") : null;
    const pattern = params?.children().filter((c) => c.isNamed())[0];
    const inner = pattern ? (pattern.field("pattern") ?? pattern) : null;
    const keys = inner?.kind() === "object_pattern" ? inner.children().filter((c) => c.isNamed()).map((c) => c.text()) : null;
    if (params && keys && keys.every((k) => k === "contract" || k === "path")) {
      return `filter: ${value.text().replace(params.text(), "(contract, path)")}`;
    }
    return `filter: (contract, path) => (${value.text()})({ contract, path })`;
  }
  if (p.key === "customErrorResponseBodySchema") {
    if (isFunction(value)) return `errorResponseBodySchema: (definedErrors, status, defaultSchema) => (${value.text()})(definedErrors, status) ?? defaultSchema()`;
    if (value.kind() !== "object") manual.push(note(p.node, "oRPC 2 documents an empty body when errorResponseBodySchema gives null or undefined; return defaultSchema() for the default"));
    return `errorResponseBodySchema: ${value.text()}`;
  }
  return p.node.text();
}

/**
 * Moves `OpenAPIGenerator` to oRPC 2: `schemaConverters` → `converters`, and
 * `generate(router, options)` takes the document fields under `base`,
 * `filter(contract, path)`, `errorResponseBodySchema` and `version: '3.1.1'`
 * (oRPC 1's version; oRPC 2 defaults to 3.2.0), plus the error statuses oRPC 1
 * used. Reports `commonSchemas`.
 */
export function migrateOpenAPIGenerator(root: SgNode, statuses: Record<string, number> = {}): Migration {
  const out = empty();
  const model = orpc1({ checkVersion: false });
  for (const expr of root.findAll({ rule: { kind: "new_expression" } })) {
    if (model.apiOf(expr.field("constructor"))?.name !== "OpenAPIGenerator") continue;
    const options = objectArgument(expr, 0);
    const converters = propertiesOf(options).find((p) => p.key === "schemaConverters");
    if (converters) out.changes.push(renameKey(converters, "converters"));
  }
  for (const call of root.findAll({ rule: { kind: "call_expression", has: { field: "function", kind: "member_expression", has: { field: "property", regex: "^generate$" } } } })) {
    const object = call.field("function")!.field("object");
    if (!object || !generatorOf(object, model)) continue;
    const args = argumentsOf(call);
    const options = objectArgument(call, 1);
    const extra: string[] = [];
    if (Object.keys(statuses).length) {
      const { property, migration } = errorStatusesProperty(call, statuses, "@orpc/openapi");
      out.changes.push(...migration.changes);
      extra.push(property);
    }
    if (!options) {
      if (args[1]) {
        out.manual.push(note(call, "generate()'s options aren't an object literal; move document fields into base and set version: '3.1.1' by hand"));
        continue;
      }
      if (args[0]) out.changes.push(insertAt(args[0], args[0].range().end.index, `, { ${["version: '3.1.1'", ...extra].join(", ")} }`));
      continue;
    }
    const props = propertiesOf(options);
    for (const p of props) if (p.key === "commonSchemas") out.manual.push(note(p.node, "commonSchemas is gone in oRPC 2; put the schemas in base.components.schemas"));
    const hasFilter = props.some((p) => p.key === "filter");
    const doc = props.filter((p) => DOCUMENT_FIELDS.has(p.key) || p.key.startsWith("x-"));
    const rest = props.filter((p) => !doc.includes(p) && p.key !== "commonSchemas").map((p) => migratedProperty(p, hasFilter, out.manual));
    const kept = props.filter((p) => p.key === "commonSchemas").map((p) => p.node.text());
    if (options.text().includes("\n")) {
      const indent = indentOf(props[0]?.node ?? options);
      const deeper = (text: string) => text.replaceAll("\n", "\n  ");
      const lines = [`${indent}version: '3.1.1'`];
      if (doc.length) lines.push(`${indent}base: {\n${doc.map((p) => `${indent}  ${deeper(p.node.text())}`).join(",\n")},\n${indent}}`);
      lines.push(...[...rest, ...kept, ...extra].map((l) => indent + l));
      out.changes.push(replace(options, `{\n${lines.join(",\n")},\n${lineIndent(options)}}`));
    } else {
      const base = doc.length ? [`base: { ${doc.map((p) => p.node.text()).join(", ")} }`] : [];
      out.changes.push(replace(options, `{ ${["version: '3.1.1'", ...base, ...rest, ...kept, ...extra].join(", ")} }`));
    }
  }
  return out;
}
