import { parse, type SgRoot } from "codemod/ast-grep";
import { step, forEachFile } from "codemod/workflow";
import {
  inspect,
  type InspectOptions,
  type Location,
  type MongooseFacts,
} from "@codemod-models/mongoose-8";

export type Finding = {
  model: string;
  fields: string[];
  queryLocation: Location;
  schemaLocation: Location;
  reason: "no-declared-leading-index";
};
const queries = new Set([
  "find",
  "findOne",
  "findById",
  "countDocuments",
  "exists",
]);
export function reportUnindexed(
  root: SgRoot,
  opts: InspectOptions = {},
): Finding[] {
  const facts = inspect(root, opts),
    findings: Finding[] = [];
  const cache = new Map<string, MongooseFacts>([
    [root.relativeFilename(), facts],
  ]);
  const sorted = [...facts.queries].sort(
    (a, b) =>
      a.location.start - b.location.start || b.location.end - a.location.end,
  );
  const seen = new Set<number>();
  for (const q of sorted) {
    if (
      seen.has(q.location.start) ||
      !queries.has(q.origin) ||
      !q.modelRef ||
      !q.fields?.length
    )
      continue;
    seen.add(q.location.start);
    const path = q.modelRef.location.path;
    const modelRoot = q.modelRef.node.getRoot();
    const modelFacts = cache.get(path) ?? inspect(modelRoot);
    cache.set(path, modelFacts);
    const declaration = q.modelRef.node;
    const model = modelFacts.models.find(
      (m) =>
        m.name === q.model ||
        m.binding.range().start.index === declaration.range().start.index ||
        (declaration.kind() === "variable_declarator" &&
          declaration.field("name")?.range().start.index ===
            m.binding.range().start.index),
    );
    const schema = modelFacts.schemas.find((s) => s.name === model?.schema);
    if (
      !model ||
      !schema ||
      schema.opaque ||
      modelFacts.indexes.some(
        (i) => i.schema === schema.name && !i.fields.length,
      )
    )
      continue;
    const leading = new Set([
      "_id",
      ...schema.fields.filter((f) => f.indexed).map((f) => f.name),
    ]);
    for (const index of modelFacts.indexes)
      if (index.schema === schema.name) {
        for (const k of index.fields) {
          leading.add(k);
          if (!q.fields.includes(k)) break;
        }
      }
    const fields = [...new Set(q.fields)].filter(
      (k) =>
        !k.startsWith("$") &&
        !leading.has(k) &&
        schema.fields.some((f) => f.name === k),
    );
    if (fields.length)
      findings.push({
        model: model.collectionModel ?? model.name,
        fields,
        queryLocation: q.location,
        schemaLocation: schema.location,
        reason: "no-declared-leading-index",
      });
  }
  return findings;
}
export function encodeFindings(findings: Finding[]): string {
  return JSON.stringify(findings, null, 2);
}

export default async function main() {
  for (const language of ["javascript", "typescript", "tsx"] as const) {
    const includes = {
      javascript: ["**/*.js", "**/*.mjs", "**/*.cjs", "**/*.jsx"],
      typescript: ["**/*.ts", "**/*.mts", "**/*.cts"],
      tsx: ["**/*.tsx"],
    };

    await step(
      "Report candidate unindexed queries (" + language + ")",
      forEachFile(
        {
          language,
          include: includes[language],
          exclude: [
            "**/node_modules/**",
            "**/dist/**",
            "**/build/**",
            "**/*.d.ts",
          ],
        },
        (file) => {
          const findings = reportUnindexed(parse(file), {
            semanticLanguage: language,
          });
          if (findings.length) console.log(JSON.stringify(findings));
          return findings.length ? findings : undefined;
        },
      ),
    );
  }
}
