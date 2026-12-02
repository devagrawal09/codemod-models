// Recognizing SQLAlchemy through imports.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inStep, project } from "./harness.ts";

const pathsIn = () => {
  const m = sqlalchemy();
  return m.findApiCalls(parseFile("app/db.py")).map((c) => c.api.path);
};

test("a name imported from sqlalchemy is its API", async () => {
  const out = await inStep(pathsIn, project({ "app/db.py": "from sqlalchemy import create_engine\ncreate_engine('sqlite://')\n" }));
  assert.deepEqual(out, ["sqlalchemy.create_engine"]);
});

test("an aliased import is its API", async () => {
  const out = await inStep(pathsIn, project({ "app/db.py": "from sqlalchemy.orm import sessionmaker as sm\nsm()\n" }));
  assert.deepEqual(out, ["sqlalchemy.orm.sessionmaker"]);
});

test("import sqlalchemy as sa reaches through attributes", async () => {
  const out = await inStep(pathsIn, project({ "app/db.py": "import sqlalchemy as sa\nsa.orm.relationship('A')\nsa.Column(sa.Integer)\n" }));
  assert.deepEqual(out, ["sqlalchemy.orm.relationship", "sqlalchemy.Column"]);
});

test("a wildcard import makes its names APIs", async () => {
  const out = await inStep(pathsIn, project({ "app/db.py": "from sqlalchemy import *\ncreate_engine('sqlite://')\n" }));
  assert.deepEqual(out, ["sqlalchemy.create_engine"]);
});

test("a name re-exported by a workspace module is its API", async () => {
  const out = await inStep(pathsIn, project({
    "app/__init__.py": "",
    "app/sa.py": "from sqlalchemy import Column, Integer\n",
    "app/db.py": "from app.sa import Column, Integer\nColumn(Integer)\n",
  }));
  assert.deepEqual(out, ["sqlalchemy.Column"]);
});

test("a local function with a SQLAlchemy name isn't its API", async () => {
  const out = await inStep(pathsIn, project({ "app/db.py": "def create_engine(url):\n    return url\ncreate_engine('x')\n" }));
  assert.deepEqual(out, []);
});
