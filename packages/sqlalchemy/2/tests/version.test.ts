// The version check: which SQLAlchemy a file's project declares.
import { test } from "node:test";
import assert from "node:assert/strict";
import { errorOf, inStep } from "./harness.ts";

const FILE = { "app/db.py": "from sqlalchemy import create_engine\nengine = create_engine('sqlite://')\n" };
const engines = () => sqlalchemy().findEngines(parseFile("app/db.py")).length;

for (const [name, manifest] of [
  ["a PEP 621 pyproject.toml", { "pyproject.toml": `[project]\nname = "a"\ndependencies = ["SQLAlchemy>=2.0,<3"]\n` }],
  ["a Poetry pyproject.toml", { "pyproject.toml": `[tool.poetry.dependencies]\npython = "^3.10"\nSQLAlchemy = "^2.0.30"\n` }],
  ["a Poetry table with extras", { "pyproject.toml": `[tool.poetry.dependencies]\nsqlalchemy = { version = "^2.0", extras = ["asyncio"] }\n` }],
  ["requirements.txt", { "requirements.txt": "flask==3.0\nSQLAlchemy==2.0.36  # pinned\n" }],
  ["requirements/base.txt", { "requirements/base.txt": "sqlalchemy[asyncio]~=2.0.0\n" }],
  ["setup.py", { "setup.py": `setup(name="a", install_requires=["sqlalchemy>=2.0,<2.1"])\n` }],
  ["setup.cfg", { "setup.cfg": "[options]\ninstall_requires =\n    SQLAlchemy>=2.0\n" }],
] as const) {
  test(`SQLAlchemy 2.x declared in ${name} is read`, async () => {
    assert.equal(await inStep(engines, { ...manifest, ...FILE }), 1);
  });
}

test("a requirement on another major throws, naming the file and its range", async () => {
  const error = await errorOf(engines, { "pyproject.toml": `[project]\ndependencies = ["SQLAlchemy>=1.3,<2"]\n`, ...FILE });
  assert.match(error, /app\/db\.py: this model reads SQLAlchemy 2\.x, but pyproject\.toml declares SQLAlchemy >=1\.3,<2/);
});

test("a lockfile's installed 2.x wins over an open range", async () => {
  const out = await inStep(engines, {
    "pyproject.toml": `[tool.poetry.dependencies]\nSQLAlchemy = ">=1.3"\n`,
    "poetry.lock": `[[package]]\nname = "sqlalchemy"\nversion = "2.0.36"\n`,
    ...FILE,
  });
  assert.equal(out, 1);
});

test("a manifest bumped past the lockfile is the intent", async () => {
  const out = await inStep(engines, {
    "pyproject.toml": `[tool.poetry.dependencies]\nSQLAlchemy = "^2.0"\n`,
    "poetry.lock": `[[package]]\nname = "sqlalchemy"\nversion = "1.3.24"\n`,
    ...FILE,
  });
  assert.equal(out, 1);
});

test("the nearest manifest wins in a monorepo", async () => {
  const out = await inStep(() => sqlalchemy().findEngines(parseFile("services/api/app/db.py")).length, {
    "pyproject.toml": `[project]\ndependencies = ["SQLAlchemy<2"]\n`,
    "services/api/requirements.txt": "SQLAlchemy==2.0.36\n",
    "services/api/app/db.py": FILE["app/db.py"],
  });
  assert.equal(out, 1);
});

test("a project that doesn't declare SQLAlchemy throws", async () => {
  const error = await errorOf(engines, { "requirements.txt": "flask\n", ...FILE });
  assert.match(error, /no pyproject\.toml, setup\.py, setup\.cfg, Pipfile or requirements file declares SQLAlchemy/);
});

test("checkVersion: false reads any project", async () => {
  const out = await inStep(() => sqlalchemy({ checkVersion: false }).findEngines(parseFile("app/db.py")).length, FILE);
  assert.equal(out, 1);
});

test("an unknown option throws", async () => {
  const error = await errorOf(() => sqlalchemy({ version: 1 } as never), FILE);
  assert.match(error, /sqlalchemy\(\): unknown option `version`/);
});
