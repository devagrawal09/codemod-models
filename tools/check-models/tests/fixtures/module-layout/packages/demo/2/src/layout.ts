import { parse, symbols, type Lookup } from "codemod/ast-grep";
import { kind } from "codemod/main";
import type TSX from "codemod/langs/tsx";
import { moveFile } from "codemod/ast-edit";
import { createFile } from "codemod/workflow";
import { files } from "codemod/files";
import { crawl } from "codemod/semantic";
/** Uses the old layout. */
export function old(): unknown[] {
  const root = parse<TSX>("tsx", "x").root();
  const uses: Lookup | null = null;
  files.create("a.txt", "x");
  return [root, uses, kind, moveFile, createFile, symbols, crawl];
}
