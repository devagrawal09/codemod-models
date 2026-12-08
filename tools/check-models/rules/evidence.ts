/**
 * model-knows-only-itself across files: weak hits count only with strong
 * evidence in the same package. Pure, so the workflow body runs it on the
 * scan results.
 */
import type { Finding } from "./common.ts";
import { type Packages, packageOf } from "./packages.ts";

const RULE = "model-knows-only-itself";

/**
 * Drop weak findings (a bare framework name as a whole string, or a public
 * name or path whose only framework word is also English: `nextInChain`,
 * `usesNext`) unless the same package has strong evidence for that
 * framework: an import of its model or modules, a module path in a string,
 * embedded code, a file or directory named after it, or a non-ambiguous name. Returns what is kept and how many
 * were dropped.
 */
export function weighEvidence<F extends Finding>(findings: readonly F[], packages: Packages): { kept: F[]; dropped: F[] } {
  const strong = new Set<string>();
  const pkgOf = (f: Finding) => packageOf(f.file, packages)?.dir ?? "";
  for (const f of findings) if (f.rule === RULE && f.framework && !f.weak) strong.add(`${pkgOf(f)} ${f.framework}`);
  const kept: F[] = [];
  const dropped: F[] = [];
  for (const f of findings) {
    if (f.rule === RULE && f.weak && !strong.has(`${pkgOf(f)} ${f.framework}`)) dropped.push(f);
    else kept.push(f);
  }
  return { kept, dropped };
}
