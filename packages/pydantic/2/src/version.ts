import type { SgNode } from "codemod/ast-grep";

import { pydanticMajorOf, type Found } from "./requirements.ts";

const MAJOR = 2;
const SKIP = "pass pydantic({ checkVersion: false }) to read it anyway";

export const MODULES = ["pydantic", "pydantic_core", "pydantic_settings"];

/**
 * Checks that `node`'s file is on Pydantic 2: the nearest pyproject.toml,
 * setup.py, setup.cfg, Pipfile or requirements file at or above it that
 * declares pydantic installs 2.x. Throws otherwise, naming the file.
 */
export function checkPydantic2(node: SgNode, cache: Map<string, Found | null>): void {
  const path = node.getRoot().relativeFilename();
  const found = pydanticMajorOf(path, cache);
  if (!found) {
    throw new Error(`${path}: no pyproject.toml, setup.py, setup.cfg, Pipfile or requirements file at or above it declares pydantic; pydantic() reads Pydantic ${MAJOR} (${SKIP})`);
  }
  if (found.major === null) {
    throw new Error(`${path}: ${found.declared} doesn't say which pydantic major it installs; pydantic() reads Pydantic ${MAJOR} (${SKIP})`);
  }
  if (found.major !== MAJOR) {
    throw new Error(`${path}: ${found.declared} is pydantic ${found.major}; pydantic() reads Pydantic ${MAJOR} (${SKIP})`);
  }
}
