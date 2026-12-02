import type { SgNode } from "codemod/ast-grep";

import { pydanticMajorOf, type Found } from "./requirements.ts";

const MAJOR = 1;
const SKIP = "pass pydantic({ checkVersion: false }) to read it anyway";

/** Every module that has served the Pydantic 1 API, for `checkVersion: false`. */
export const ALL_MODULES = ["pydantic", "pydantic.v1"];

/**
 * The modules that serve the Pydantic 1 API in `node`'s file: `pydantic`
 * (and `pydantic.v1`, which 1.10.17+ also ship) on a 1.x package, only
 * `pydantic.v1` on a later one, which keeps Pydantic 1 there. Throws when
 * nothing at or above the file declares pydantic, or its major serves no
 * Pydantic 1 API.
 */
export function pydantic1Modules(node: SgNode, cache: Map<string, Found | null>): string[] {
  const path = node.getRoot().relativeFilename();
  const found = pydanticMajorOf(path, cache);
  if (!found) {
    throw new Error(`${path}: no pyproject.toml, setup.py, setup.cfg, Pipfile or requirements file at or above it declares pydantic; pydantic() reads Pydantic ${MAJOR} (${SKIP})`);
  }
  if (found.major === null) {
    throw new Error(`${path}: ${found.declared} doesn't say which pydantic major it installs; pydantic() reads Pydantic ${MAJOR} (${SKIP})`);
  }
  if (found.major === MAJOR) return ALL_MODULES;
  if (found.major > MAJOR) return ["pydantic.v1"];
  throw new Error(`${path}: ${found.declared} is pydantic ${found.major}; pydantic() reads Pydantic ${MAJOR} (${SKIP})`);
}
