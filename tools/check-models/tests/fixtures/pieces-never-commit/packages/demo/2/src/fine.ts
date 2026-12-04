import { createFile } from "codemod/files";
import type { SgNode } from "codemod/ast-grep";
/** Returns changes. */
export const make = (node: SgNode) => [createFile("a.ts", "x"), node.replace("y")];
/** A write that is not a file. */
export function log() {
  const out = { write(text: string) { return text; } };
  out.write("z");
}
