import type { SgNode } from "codemod/ast-grep";
import { legacyUrlFacts, type LegacyUrlUse } from "@codemod-models/node-24";

function row(use: LegacyUrlUse, form: string) {
  const line = use.node.range().start.line + 1;
  if (use.kind !== "call") return { line, form, kind: use.kind };
  const { input, consumer, parseQueryString, slashesDenoteHost } = use.call;
  const fields = consumer.kind === "destructured" ? consumer.fields :
    consumer.kind === "inline" || consumer.kind === "local" ? consumer.reads.map(r => r.queryKey === undefined ? r.field : `${r.field}.${r.queryKey}`) : [];
  return { line, form, kind: use.kind, staticInput: input !== null, consumer: consumer.kind, fields, parseQueryString, slashesDenoteHost };
}

/** List attributable legacy parser sites without planning or committing any edits. */
export function reportFile(root: SgNode) {
  const { bindings, direct } = legacyUrlFacts(root);
  return [...bindings.flatMap(b => b.uses.map(u => row(u, b.form))), ...direct.map(d => row(d.use, "direct"))]
    .sort((a, b) => a.line - b.line);
}
