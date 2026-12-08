import { parse, symbols, type Lookup } from "codemod/ast-grep";
import { kind } from "codemod/main";
import type TSX from "codemod/langs/tsx";
import { moveFile } from "codemod/ast-edit";
import { files } from "codemod/files";
/** Uses the old layout. */
export function old(): unknown[] {
  const root = parse<TSX>("tsx", "x").root();
  const uses: Lookup | null = null;
  return [root, uses, kind, moveFile, files, symbols];
}
