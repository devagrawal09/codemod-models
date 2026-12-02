// codemod run . : moves Drizzle ORM 0.x code to 1.x. It rewrites the code
// first, while package.json still declares 0.x, and bumps drizzle-orm last.
import { parse } from "codemod/ast-grep";
import { dependencies } from "codemod/deps";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import {
  declaresDrizzle0,
  migrateCasing,
  migrateClients,
  migrateQueries,
  migrateRelations,
  migrateValidatorImports,
  readCasings,
  readRelationsParts,
  readRelationTargets,
  VALIDATOR_MOVES,
} from "./src/index.ts";

const FILES = {
  include: ["**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}"],
  exclude: ["**/node_modules/**", "**/dist/**", "**/.next/**", "**/build/**"],
};

export default async function main({ params }: { params: { drizzleVersion?: string } }) {
  const range = params.drizzleVersion ?? "^1.0.0-rc.3";

  const read = await step(
    "Read relations and clients",
    forEachFile(FILES, (file) => {
      if (!declaresDrizzle0(file.path) || !file.text.includes("drizzle")) return undefined;
      const root = parse(file).root();
      return { parts: readRelationsParts(root), targets: readRelationTargets(root), casings: readCasings(root) };
    }),
  );
  const parts = read.outputs.flatMap((o) => o.parts);
  const targets: Record<string, Record<string, string>> = {};
  for (const output of read.outputs) {
    for (const [table, relations] of Object.entries(output.targets)) targets[table] = { ...targets[table], ...relations };
  }
  const casings = [...new Set(read.outputs.flatMap((o) => o.casings))];
  if (casings.length > 1) throw new Error(`clients set different casings (${casings.join(", ")}); 1.x sets casing per table, so pick one per table by hand first`);

  // Each step returns what it couldn't rewrite in a file, and leaves that file as it was.
  const queries = await step(
    "Rewrite relational queries",
    forEachFile(FILES, (file) => {
      if (!declaresDrizzle0(file.path) || !file.text.includes(".query.")) return undefined;
      try {
        commitChanges(migrateQueries(parse(file).root(), targets));
        return undefined;
      } catch (error) {
        return String(error instanceof Error ? error.message : error);
      }
    }),
  );

  const relations = await step(
    "Rewrite relations as defineRelationsPart",
    forEachFile(FILES, (file) => {
      if (!declaresDrizzle0(file.path) || !file.text.includes("relations")) return undefined;
      try {
        commitChanges(migrateRelations(parse(file).root()));
        return undefined;
      } catch (error) {
        return String(error instanceof Error ? error.message : error);
      }
    }),
  );

  const clients = await step(
    "Give clients relations",
    forEachFile(FILES, (file) => {
      if (!declaresDrizzle0(file.path) || !file.text.includes("drizzle(")) return undefined;
      try {
        commitChanges(migrateClients(parse(file).root(), parts));
        return undefined;
      } catch (error) {
        return String(error instanceof Error ? error.message : error);
      }
    }),
  );

  const casing = casings[0];
  const cased = casing
    ? await step(
        `Move casing ${casing} to the tables`,
        forEachFile(FILES, (file) => {
          if (!declaresDrizzle0(file.path) || !file.text.includes("-core")) return undefined;
          try {
            commitChanges(migrateCasing(parse(file).root(), casing));
            return undefined;
          } catch (error) {
            return String(error instanceof Error ? error.message : error);
          }
        }),
      )
    : { outputs: [] as string[] };

  await step(
    "Import validators from drizzle-orm",
    forEachFile(FILES, (file) => {
      if (!declaresDrizzle0(file.path) || !/drizzle-(zod|valibot|typebox|arktype)/.test(file.text)) return undefined;
      commitChanges(migrateValidatorImports(parse(file).root()));
      return undefined;
    }),
  );

  await step(`Bump drizzle-orm to ${range}`, () => {
    const deps = dependencies();
    const apps = deps
      .declarations("drizzle-orm")
      .filter((d) => d.package !== null && /^\D*0\./.test(d.range))
      .map((d) => d.package!);
    if (!apps.length) return;
    deps.bump("drizzle-orm", range, { in: apps });
    if (deps.declarations("drizzle-kit", { in: apps }).length) deps.bump("drizzle-kit", range, { in: apps });
    for (const validator of Object.keys(VALIDATOR_MOVES)) {
      if (deps.declarations(validator, { in: apps }).length) deps.remove(validator, { in: apps });
    }
  });

  return { leftForYou: [...queries.outputs, ...relations.outputs, ...clients.outputs, ...cased.outputs] };
}
