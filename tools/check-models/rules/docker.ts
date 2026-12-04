/**
 * docker-knows-no-framework: the docker model imports no framework model
 * and names no framework's build output or server. A no-op until
 * `packages/docker/<version>` exists; the workflow notes that.
 */
import type { SgNode } from "codemod/ast-grep";
import { type Finding, lineOf, literalText } from "./common.ts";
import { moduleRefs } from "./imports.ts";

/** Strings that belong to a framework, not to Docker. */
export const FRAMEWORK_STRINGS: readonly RegExp[] = [
  /(^|[^\w])\.next\b/, /(^|[^\w])\.output\b/, /(^|[^\w])\.nuxt\b/, /(^|[^\w])\.svelte-kit\b/, /(^|[^\w])\.vinxi\b/,
  /\bnext (start|build|dev)\b/, /\bserver\.js\b/, /\bnitro/i, /\bvinxi/i, /\bstandalone\b/, /\btanstack\b/i,
  /\bnext\.config\b/, /\bvite (build|preview)\b/,
];

/** Findings for one file of the docker model. */
export function dockerKnowsNoFramework(path: string, root: SgNode): Finding[] {
  const findings: Finding[] = [];
  for (const ref of moduleRefs(root)) {
    if (ref.specifier.startsWith("@codemod-models/") && !ref.specifier.startsWith("@codemod-models/docker")) {
      findings.push({ file: path, line: lineOf(ref.node), rule: "docker-knows-no-framework", message: `imports ${ref.specifier}: the docker model imports no framework model` });
    }
  }
  for (const str of root.findAll({ rule: { any: [{ kind: "string" }, { kind: "template_string" }] } })) {
    if (str.ancestors().some((a) => a.kind() === "import_statement" || a.kind() === "export_statement" && a.field("source"))) continue;
    const text = literalText(str);
    const hit = FRAMEWORK_STRINGS.find((re) => re.test(text));
    if (hit) findings.push({ file: path, line: lineOf(str), rule: "docker-knows-no-framework", message: `framework-specific string ${JSON.stringify(text.slice(0, 50))}: take it from the framework model as a parameter` });
  }
  return findings;
}
