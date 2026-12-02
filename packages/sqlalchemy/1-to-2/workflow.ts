// codemod run . : moves SQLAlchemy 1.4 code to 2.0. It rewrites the code
// first, while the manifests still declare 1.x, and moves the requirement last.
//
// Params:
// - sqlalchemyVersion: the 2.x version to require (default "2.0")
// - typed: also type the declarative classes (`Mapped[...]`, `mapped_column`)
// - select: also turn `session.query(...)` chains into `select()`
// - optional: "Optional" (default) or "union" (`T | None`) for typed columns
// - types: Python types for custom column types, by name: {"GUID": "uuid:UUID"}
import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { forEachFile, step } from "codemod/workflow";
import { sqlalchemy as sqlalchemy1 } from "@codemod-models/sqlalchemy-1";
import {
  bumpRequirement,
  declaresSqlAlchemy1,
  migrateBinding,
  migrateConnectBlocks,
  migrateExecutions,
  migrateImports,
  migrateOrm,
  migrateSelect,
  migrateStatements,
  migrateTyped,
  modelsByName,
  rewriteFile,
} from "./src/index.ts";

const FILES = {
  include: ["**/*.py"],
  language: "python",
  exclude: ["**/.venv/**", "**/venv/**", "**/site-packages/**", "**/node_modules/**", "**/build/**", "**/dist/**", "**/__pycache__/**", "**/alembic/versions/**", "**/migrations/versions/**"],
};

// The manifests that can declare SQLAlchemy (the package's MANIFESTS; a selector is read in the body, before any step).
const MANIFEST_FILES = ["**/pyproject.toml", "**/setup.py", "**/setup.cfg", "**/Pipfile", "**/requirements*.txt", "**/requirements/*.txt"];

interface Params {
  sqlalchemyVersion?: string;
  typed?: boolean;
  select?: boolean;
  optional?: "Optional" | "union";
  types?: Record<string, string>;
}

export default async function main({ params }: { params: Params }) {
  const version = params.sqlalchemyVersion ?? "2.0";

  // A connect() block that wrote relied on 1.x autocommit, unless its engine was already 2.0-style.
  const engines = await step(
    "Read engines",
    forEachFile(FILES, (file) => {
      if (!file.text.includes("engine") || !declaresSqlAlchemy1(file.path)) return undefined;
      const found = sqlalchemy1({ checkVersion: false }).findEngines(parse(file).root());
      return found.length ? found.map((e) => e.future) : undefined;
    }),
  );
  const futures = engines.outputs.flat();
  const legacyEngines = !futures.some((f) => f);

  const left: (readonly string[])[] = [];
  const keep = (r: { readonly outputs: readonly (readonly string[])[] }) => left.push(...r.outputs);

  keep(await step("Move imports and renamed functions", forEachFile(FILES, (file) => rewriteFile(file, migrateImports))));
  keep(await step("Rewrite select, insert, update, delete and case", forEachFile(FILES, (file) => rewriteFile(file, migrateStatements))));
  keep(await step("Rewrite executions", forEachFile(FILES, (file) => rewriteFile(file, migrateExecutions))));
  keep(await step("Commit connect() blocks that wrote under autocommit", forEachFile(FILES, (file) => rewriteFile(file, (root) => migrateConnectBlocks(root, legacyEngines)))));
  if (!legacyEngines && futures.some((f) => !f)) {
    left.push(["Some engines use future=True and some don't, so connect() blocks that wrote under 1.x autocommit weren't changed; give each one `conn.commit()` or `engine.begin()` by hand"]);
  }
  keep(await step("Unbind metadata and drop removed options", forEachFile(FILES, (file) => rewriteFile(file, migrateBinding))));
  keep(await step("Rewrite loader paths, Query.get and rows", forEachFile(FILES, (file) => rewriteFile(file, migrateOrm))));

  if (params.typed) {
    const read = await step(
      "Read mapped classes",
      forEachFile(FILES, (file) => (file.text.includes("sqlalchemy") && declaresSqlAlchemy1(file.path) ? file.path : undefined)),
    );
    const paths = read.outputs;
    const optional = params.optional ?? "Optional";
    const types = params.types ?? {};
    keep(await step("Type mapped classes", forEachFile(FILES, (file) => rewriteFile(file, (root) => migrateTyped(root, modelsByName(paths), { optional }, types)))));
  }
  if (params.select) keep(await step("Rewrite queries as select()", forEachFile(FILES, (file) => rewriteFile(file, migrateSelect))));

  const bumped = await step(
    `Require SQLAlchemy ${version}`,
    forEachFile(MANIFEST_FILES, (file) => {
      if (!/sqlalchemy/i.test(file.text)) return undefined;
      const result = bumpRequirement(file.path, file.text, version);
      if (result.text === file.text) return undefined;
      file.write(result.text, { check: false });
      const dir = file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/") + 1) : "";
      const lock = ["poetry.lock", "uv.lock", "Pipfile.lock", "pdm.lock"].find((name) => files.exists(`${dir}${name}`));
      return [...result.left, ...(lock ? [`${dir}${lock}: still locks SQLAlchemy 1.x; update it (poetry lock, uv lock...)`] : [])];
    }),
  );

  return { leftForYou: [...left.flat(), ...bumped.outputs.flat()] };
}
