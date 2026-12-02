import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree, type JsonValue, type WorkflowRun } from "codemod/testing";

const WORKFLOW = fileURLToPath(new URL("../workflow.ts", import.meta.url));

/** A pyproject.toml declaring SQLAlchemy `range` (PEP 621). */
export function pyproject(range = ">=1.4,<2"): string {
  return `[project]\nname = "app"\nversion = "0.1.0"\ndependencies = ["SQLAlchemy${range}", "psycopg2"]\n`;
}

/** Models most specs share: users and their addresses. */
export const MODELS = `from sqlalchemy import Column, ForeignKey, Integer, String
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    name = Column(String(50), nullable=False)
    addresses = relationship("Address", back_populates="user")


class Address(Base):
    __tablename__ = "addresses"
    id = Column(Integer, primary_key=True)
    email = Column(String(120))
    user_id = Column(Integer, ForeignKey("users.id"))
    user = relationship("User", back_populates="addresses")
`;

/** Files for a spec; `null` leaves out one the project has by default. */
export type Files = Record<string, FileTree[string] | null>;

/** Run the migration on a SQLAlchemy 1.4 project with `files` (plus `app/models.py` and a pyproject.toml unless given). */
export async function migrate(files: Files, params: Record<string, JsonValue> = {}): Promise<WorkflowRun> {
  const all: Files = { "pyproject.toml": pyproject(), "app/__init__.py": "", "app/models.py": MODELS, ...files };
  const target = Object.fromEntries(Object.entries(all).filter(([, text]) => text !== null)) as FileTree;
  const run = await runWorkflow(WORKFLOW, { host: "quickjs", target, params });
  if (!run.ok) throw new Error(`workflow failed: ${run.error ?? run.steps.find((s) => s.error)?.error}`);
  return run;
}

/** Run the migration on `before` and compare each file of `after` with what it left. */
export async function migrates(before: Files, after: Record<string, string>, params: Record<string, JsonValue> = {}): Promise<void> {
  const run = await migrate(before, params);
  for (const [path, text] of Object.entries(after)) assert.equal(run.files[path], text, path);
}

/** What the migration left for you to do. */
export async function leftOver(before: Files, params: Record<string, JsonValue> = {}): Promise<string[]> {
  return ((await migrate(before, params)).output as { leftForYou: string[] }).leftForYou;
}
