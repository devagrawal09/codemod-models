/**
 * The engine half of the Rust gap pass. `classifyRustSource` reads the file. This asks
 * `types("rust")` and `symbols("rust")` for a receiver's declared type, and uses a curve named
 * there when the checker returns one. If those lookups throw, or the type text has no curve,
 * the same-file syntactic lookup stands. Called from a workflow step, where the lookups exist.
 */
import { parse, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";
import { symbols, types } from "codemod/semantic";
import { pickRust, rustCallToken, type RustFileScan } from "@codemod-models/crypto-inventory-1";
import type { LibrarySecurity } from "@codemod-models/security-facts-1";
import { applyRustGaps, curveIn, type CurveHint } from "./rust-pass.ts";
import { rustCallers } from "./rust-callers.ts";
import { rustPrivateKeyExports } from "./rust-privatekey-provenance.ts";
import { rustTraitCallers, type TraitSink } from "./rust-trait-callers.ts";
import { rustResultReceivers } from "./rust-result-receivers.ts";

function blank(file: string): RustFileScan {
  return { file, imports: [], uses: [], headers: [], lookalikes: [], markers: [], probes: {}, models: [], notModeled: [] };
}

/** Curves the checker already wrote on a receiver or a return type, by call line. A miss is not a hint. */
async function engineCurves(root: SgNode): Promise<Map<number, CurveHint>> {
  const hints = new Map<number, CurveHint>();
  let definition: ReturnType<typeof symbols>["definition"] | null = null;
  let typeOf: ReturnType<typeof types>["typeOf"] | null = null;
  try {
    definition = symbols("rust").definition;
  } catch {
    return hints;
  }
  try {
    typeOf = types("rust").typeOf;
  } catch {
    // The annotation and the syntactic lookup still run.
  }
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    let callee = call.field("function");
    if (callee?.kind() === "generic_function") callee = callee.field("function");
    const receiver = callee?.kind() === "field_expression" ? callee.field("value") : null;
    const texts: string[] = [];
    if (typeOf && receiver) {
      try {
        const type = typeOf.get(receiver) ?? typeOf.get(receiver, { partial: true });
        if (type) texts.push(type);
      } catch {
        // Syntax stands.
      }
    }
    if (receiver) {
      try {
        const base = receiver.kind() === "field_expression" ? receiver.field("field") : receiver.kind() === "reference_expression" ? receiver.field("value") : receiver;
        const def = base ? definition.get(base)?.[0] : undefined;
        const chain = def ? [def.node, ...def.node.ancestors()] : [];
        const holder = chain.find((node) => node.kind() === "parameter" || node.kind() === "let_declaration" || node.kind() === "field_declaration");
        const annotation = holder?.field("type")?.text();
        if (annotation) texts.push(annotation);
      } catch {
        // Syntax stands.
      }
    } else {
      const fn = call.ancestors().find((node) => node.kind() === "function_item");
      const returned = fn?.field("return_type")?.text();
      if (returned) texts.push(returned);
    }
    const curve = texts.map((text) => curveIn(text)).find((item) => item !== null);
    if (curve) hints.set(rustCallToken(call).range().start.line + 1, { curve, how: `types/symbols: declared type names ${curve}` });
  }
  return hints;
}

/**
 * Fills the inventory's Rust scan: a curve carried on a type, `Shared::new` / `shared` as
 * key-agreement, and `public` / `export` on a modeled key. A file the inventory skipped still
 * gets those method calls when the source has them.
 */
export async function enrichRust(root: SgNode, scan: RustFileScan | null, source: string, libraries: readonly LibrarySecurity[], path?: string, versions?: Record<string, string>): Promise<RustFileScan> {
  const file = scan?.file ?? path ?? root.getRoot().relativeFilename();
  const hints = await engineCurves(root);
  const base = scan ?? blank(file);
  if (scan?.uses.length) base.uses.push(...rustResultReceivers(root, scan.uses, pickRust(libraries, versions)));
  const next = applyRustGaps(base, source, libraries, hints);
  next.probes["rust-pass"] = hints.size ? "types/symbols where the type names a curve, else syntax" : "syntax: declared type in this file";
  try {
    next.uses.push(...rustPrivateKeyExports(root, file, next.uses, libraries));
  } catch (error) {
    next.probes["rust SSH key origins"] = `unavailable: ${String(error).slice(0, 120)}`;
  }
  try {
    next.uses.push(...rustCallers(root, next.uses));
  } catch (error) {
    next.probes["local callers"] = `unavailable: ${String(error).slice(0, 120)}`;
  }
  return next;
}

/** The dispatch graph spans files; collect all direct scans before projecting trait operations. */
export function enrichRustTraitCallers(scans: { file: string; probes: Record<string, string>; uses: TraitSink[] }[]): void {
  const byFile = new Map(scans.map((scan) => [scan.file, scan]));
  function* sources() {
    for (const scan of scans) {
      if (!scan.uses.some((use) => use.typeEvidence.crate)) continue;
      try {
        yield { root: parse({ path: scan.file, text: files.read(scan.file) }, { language: "rust" }).root(), uses: scan.uses };
      } catch (error) {
        scan.probes["trait callers"] = `unavailable: ${String(error).slice(0, 120)}`;
      }
    }
  }
  let projections: ReturnType<typeof rustTraitCallers>;
  try {
    projections = rustTraitCallers(sources());
  } catch (error) {
    for (const scan of scans) scan.probes["trait callers"] = `unavailable: ${String(error).slice(0, 120)}`;
    return;
  }
  const byCaller = new Map<(typeof scans)[number], typeof projections>();
  for (const projection of projections) {
    const scan = byFile.get(projection.use.file);
    if (!scan) continue; // Not in the scan selector; do not seed downstream helpers either.
    scan.uses.push(projection.use);
    const group = byCaller.get(scan) ?? [];
    group.push(projection);
    byCaller.set(scan, group);
  }
  for (const [scan, group] of byCaller) {
    try {
      scan.uses.push(...rustCallers(group[0]!.site.getRoot().root(), [], group));
    } catch (error) {
      scan.probes["trait helper callers"] = `unavailable: ${String(error).slice(0, 120)}`;
    }
  }
}
