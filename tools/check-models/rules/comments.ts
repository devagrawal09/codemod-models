/**
 * no-non-tsdoc-comments: in `workflow.ts` files and model package source,
 * only TSDoc (`/** … *\/`) comments. Directives are left alone: triple-slash
 * references and `@ts-…` pragmas, which TypeScript reads.
 *
 * `--param fix=comments` deletes the flagged comments (off by default: it
 * throws away text a person wrote).
 */
import type { Edit, SgNode } from "codemod/ast-grep";
import { remove } from "codemod/ast-edit";
import { type Finding, lineOf } from "./common.ts";

/** Comments TypeScript reads, which are not documentation. */
const DIRECTIVE = /^(\/\/\/\s*<reference\b|\/\/\s*@ts-|\/\*\s*@ts-|#!)/;

/** Whether a comment is TSDoc: `/**` then anything but `/` (so `/**\/` is not). */
const isTsdoc = (text: string): boolean => text.startsWith("/**") && !text.startsWith("/**/");

/**
 * The edit that deletes a comment: a trailing comment goes with the space
 * before it, back to the end of the code on its line; a comment on its own
 * lines goes with them (`remove`).
 */
function deletion(comment: SgNode): Edit {
  const prev = comment.prev();
  if (prev && prev.range().end.line === comment.range().start.line) {
    return { startPos: prev.range().end.index, endPos: comment.range().end.index, insertedText: "" };
  }
  return remove(comment);
}

/** Findings for one file, and the edits that delete them when `fix` is on. */
export function comments(path: string, root: SgNode, fix: boolean): { findings: Finding[]; edits: Edit[] } {
  const findings: Finding[] = [];
  const edits: Edit[] = [];
  for (const comment of root.findAll({ rule: { kind: "comment" } })) {
    const text = comment.text();
    if (isTsdoc(text) || DIRECTIVE.test(text)) continue;
    const preview = text.split("\n")[0]!.slice(0, 60);
    findings.push({
      file: path,
      line: lineOf(comment),
      rule: "no-non-tsdoc-comments",
      message: `${text.startsWith("//") ? "line" : "block"} comment: only TSDoc (/** … */) is allowed: ${preview}`,
    });
    if (fix) edits.push(deletion(comment));
  }
  return { findings, edits };
}
