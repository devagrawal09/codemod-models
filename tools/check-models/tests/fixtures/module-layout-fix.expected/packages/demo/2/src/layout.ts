import { parse } from "codemod/ast-grep";
import { kind } from "codemod/ast-grep";
import type TSX from "codemod/ast-grep/langs/tsx";
import { files, moveFile } from "codemod/files";
import { symbols, type Lookup } from "codemod/semantic";
/** Uses the old layout. */
export function old(): unknown[] {
  const root = parse<TSX>("tsx", "x").root();
  const uses: Lookup | null = null;
  return [root, uses, kind, moveFile, files, symbols];
}
