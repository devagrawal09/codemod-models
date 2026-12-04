/**
 * model-knows-only-itself: a framework model knows its own framework and the
 * frameworks it really depends on (`builtOn`: derived from the framework's
 * npm dependencies and peers, or set in its config), and nothing else. The
 * Start model may import the Router model and use Router's modules, since
 * Start depends on Router; it may not know Next. Knowledge that spans
 * frameworks that do not depend on each other belongs in a workflow. Import
 * cycles stay forbidden (no-model-cycles).
 *
 * In a framework model's source (emitted files included: what a model copies
 * into apps is its knowledge too), flag:
 * - an import of the model of a framework it does not depend on
 *   (`@codemod-models/next-16` in tanstack-start). Tool and concept models
 *   (docker, taint) are fine.
 * - a module specifier of another framework, imported or held in a string,
 *   embedded code included (`"next/link"`, `from "@remix-run/node"`)
 * - a public name that names another framework: exported declarations,
 *   `export { x as y }`, `export * as ns`, and the keys of objects that an
 *   exported function returns (the model's API object: `nextCompat: {…}`)
 * - a file or directory under the package whose name names one (`src/next-compat/`)
 *
 * Weak evidence (a bare name such as `"react"` as a whole string, or a name
 * whose only framework word is also English, such as `next` in
 * `nextInChain`) counts only when the package has strong evidence for the
 * same framework (`weighEvidence` in `evidence.ts`).
 *
 * Library models (`"kind": "library"`: one library's API, such as
 * jsonwebtoken-9 or Node's `node:crypto`) follow the same rules, except that
 * other models are matched against a library by module specifier only
 * (imports, `require()`, embedded code, and strings with a subpath or scheme
 * such as `"jsonwebtoken/sign"` or `"node:crypto"`; a bare word such as
 * `"signature"` is data, not a specifier), never by identifier or path: library names are often ordinary words (`node` in `nameNode`,
 * `glob`, `ws`, `validator`). A library model may import tool, concept and
 * `builtOn` models only.
 *
 * Tool and concept models must not import framework models. package.json
 * declarations get the same import checks (`manifestFindings`).
 *
 * "Own" is the model's framework (`framework` in its config, else its
 * `packages/<framework>/<version>` dir or package name), its `aliases`
 * (more names and specifiers that are its own), and the frameworks it is
 * built on. Other frameworks are every framework a model in the repo is
 * about, and those `frameworks.ts` knows.
 */
import type { SgNode } from "codemod/ast-grep";
import { type Finding, lineOf, literalText } from "./common.ts";
import { frameworkOfSpecifier, frameworkWords, namesFramework, SPECIFIERS, specifiersIn, words } from "./frameworks.ts";
import { moduleRefs } from "./imports.ts";
import { type PackageInfo, type Packages, packageOfSpecifier } from "./packages.ts";

const RULE = "model-knows-only-itself" as const;

/** The frameworks a model may name and whose models it may import: its own and those it is built on. */
export function ownFrameworks(pkg: PackageInfo): string[] {
  return [pkg.framework ?? "", ...pkg.builtOn];
}

/** Subjects with a model: frameworks and libraries. */
const isSubject = (p: PackageInfo) => p.kind === "framework" || p.kind === "library";

/**
 * The subjects a model may not know: every known framework and library but
 * its own and its `builtOn`. `libraries` are matched by module specifier
 * only (`modules` holds their globs); `frameworks` also by name.
 */
export function otherSubjects(pkg: PackageInfo, packages: Packages): { all: string[]; frameworks: string[]; modules: Record<string, readonly string[]> } {
  const own = new Set(ownFrameworks(pkg));
  const all = new Set<string>(Object.keys(SPECIFIERS));
  const libraries = new Set<string>();
  const modules: Record<string, readonly string[]> = {};
  for (const p of Object.values(packages)) {
    if (!isSubject(p) || !p.framework) continue;
    all.add(p.framework);
    if (p.kind === "library") libraries.add(p.framework);
    if (p.modules.length) modules[p.framework] = p.modules;
  }
  const others = [...all].filter((fw) => !own.has(fw)).sort();
  return { all: others, frameworks: others.filter((fw) => !libraries.has(fw)), modules };
}

/** Why a package may not import another: null when it may. */
export function importProblem(from: PackageInfo, to: PackageInfo | null): string | null {
  if (!to || to.dir === from.dir || !isSubject(to)) return null;
  if (from.kind === "library" && to.kind === "framework" && !ownFrameworks(from).includes(to.framework ?? "")) {
    return `imports ${to.name}, the ${to.framework} model: a library model imports no framework model it is not built on`;
  }
  if (isSubject(from) && !ownFrameworks(from).includes(to.framework ?? "")) {
    return `imports ${to.name}, the ${to.framework} ${to.kind} model: ${from.framework} does not depend on ${to.framework} (builtOn: ${from.builtOn.join(", ") || "none"}); compose them in a workflow`;
  }
  if ((from.kind === "tool" || from.kind === "concept") && to.kind === "framework") {
    return `imports ${to.name}, the ${to.framework} model: a ${from.kind} model imports no framework model`;
  }
  return null;
}

/** Whether a specifier is one of the model's own aliases. */
const isAlias = (specifier: string, pkg: PackageInfo) => pkg.aliases.some((a) => specifier === a || specifier.startsWith(`${a}/`));

/** Names a file makes public: exported declarations and specifiers, and the keys of objects exported functions return. */
function publicNames(root: SgNode): { name: string; node: SgNode }[] {
  const out: { name: string; node: SgNode }[] = [];
  for (const statement of root.findAll({ rule: { kind: "export_statement" } })) {
    const decl = statement.field("declaration");
    if (decl) {
      const named = decl.field("name");
      if (named) out.push({ name: named.text(), node: named });
      for (const d of decl.findAll({ rule: { kind: "variable_declarator" } })) {
        const n = d.field("name");
        if (n && d.parent()?.equals(decl)) out.push({ name: n.text(), node: n });
      }
      const fns = [decl, ...decl.findAll({ rule: { any: [{ kind: "arrow_function" }, { kind: "function_expression" }] } })];
      for (const fn of fns) {
        for (const ret of fn.findAll({ rule: { kind: "return_statement" } })) {
          for (const key of ret.findAll({ rule: { kind: "property_identifier", inside: { kind: "pair", field: "key" } } })) out.push({ name: key.text(), node: key });
          for (const key of ret.findAll({ rule: { kind: "shorthand_property_identifier" } })) out.push({ name: key.text(), node: key });
        }
      }
    }
    for (const spec of statement.findAll({ rule: { kind: "export_specifier" } })) {
      const n = spec.field("alias") ?? spec.field("name");
      if (n) out.push({ name: n.text(), node: n });
    }
    const ns = statement.find({ rule: { kind: "namespace_export" } });
    const nsName = ns?.find({ rule: { kind: "identifier" } });
    if (nsName) out.push({ name: nsName.text(), node: nsName });
  }
  const seen = new Set<string>();
  return out.filter((n) => {
    const key = n.node.key();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Findings for one source file of a framework, library, tool or concept model. */
export function modelKnowsOnlyItself(path: string, root: SgNode, pkg: PackageInfo, packages: Packages): Finding[] {
  const findings: Finding[] = [];
  const flag = (node: SgNode | number, message: string, framework?: string, weak = false) =>
    findings.push({ file: path, line: typeof node === "number" ? node : lineOf(node), rule: RULE, message, ...(framework ? { framework } : {}), ...(weak ? { weak } : {}) });

  const refs = moduleRefs(root);
  for (const ref of refs) {
    const problem = importProblem(pkg, packageOfSpecifier(ref.specifier, packages));
    if (problem) flag(ref.node, problem, packageOfSpecifier(ref.specifier, packages)?.framework ?? undefined);
  }
  if (!isSubject(pkg)) return findings;

  const subjects = otherSubjects(pkg, packages);
  const others = subjects.all;
  const own = [...ownFrameworks(pkg).flatMap((fw) => frameworkWords(fw)), ...pkg.aliases.map(words)];

  for (const ref of refs) {
    if (ref.specifier.startsWith("@codemod-models/") || ref.specifier.startsWith(".") || isAlias(ref.specifier, pkg)) continue;
    const fw = frameworkOfSpecifier(ref.specifier, others, subjects.modules);
    if (fw) flag(ref.node, `imports "${ref.specifier}", a ${fw} module`, fw);
  }

  for (const str of root.findAll({ rule: { any: [{ kind: "string" }, { kind: "template_string" }] } })) {
    if (str.ancestors().some((a) => a.kind() === "import_statement" || (a.kind() === "export_statement" && a.field("source")) || a.kind() === "literal_type")) continue;
    if (str.parent()?.kind() === "arguments" && /^(import|require)$/.test(str.parent()?.parent()?.field("function")?.text() ?? "")) continue;
    const text = literalText(str);
    for (const specifier of specifiersIn(text)) {
      if (isAlias(specifier, pkg)) continue;
      const fw = frameworkOfSpecifier(specifier, others, subjects.modules);
      if (fw) {
        const bare = specifier === text.trim() && !/[/:.]/.test(specifier);
        if (bare && !subjects.frameworks.includes(fw)) continue;
        flag(str, `string names "${specifier}", a ${fw} module: ${fw} knowledge belongs in a workflow`, fw, bare);
        break;
      }
    }
  }

  for (const { name, node } of publicNames(root)) {
    const hit = namesFramework(name, subjects.frameworks, own);
    if (hit) flag(node, `public name ${name} names ${hit.framework}: the model's API names only its own framework`, hit.framework, hit.ambiguous);
  }

  const inner = path.slice(pkg.dir.length + 1).split("/");
  for (const part of inner) {
    const hit = namesFramework(part.replace(/\.[^.]+$/, ""), subjects.frameworks, own);
    if (hit) {
      flag(1, `path ${inner.join("/")} names ${hit.framework}: move ${hit.framework} knowledge into a workflow`, hit.framework);
      break;
    }
  }
  return findings;
}

/** package.json declarations of models a package may not import, with their line. */
export function manifestFindings(manifest: string, text: string, pkg: PackageInfo, declared: readonly string[], packages: Packages): Finding[] {
  const findings: Finding[] = [];
  for (const name of declared) {
    const problem = importProblem(pkg, packageOfSpecifier(name, packages));
    if (!problem) continue;
    const line = text.split("\n").findIndex((l) => l.includes(`"${name}"`)) + 1;
    const framework = packageOfSpecifier(name, packages)?.framework ?? undefined;
    findings.push({ file: manifest, line: line || 1, rule: RULE, message: `package.json ${problem.replace(/^imports/, "declares")}`, ...(framework ? { framework } : {}) });
  }
  return findings;
}
