/**
 * no-package-manager-logic: workflows and models leave package managers to
 * `codemod/deps`. Flags `shell` running a package manager, naming or reading
 * a lockfile or a package manager's config (`.npmrc`, `.yarnrc.yml`,
 * `bunfig.toml`, `pnpm-workspace.yaml`), and a package.json read whose `JSON.parse` result flows (by
 * `dataflow`) into `JSON.stringify` or a write.
 *
 * no-direct-formatter: flags `shell` running a formatter; formatting is
 * `languageServer(lang).format()`.
 *
 * A `shell` command is judged by its literal text, the string literals that
 * flow into its `${…}` values (`dataflow` sources), and the `case "…":` it
 * sits under, so `case "prettier": return shell\`${bin} --write\`` counts.
 */
import type { SgNode } from "codemod/ast-grep";
import { crawl, dataflow } from "codemod/semantic";
import { calleeOf, type Finding, type ImportBinding, lineOf, literalText, sameModule } from "./common.ts";

const PM = /(^|[\s;&|(`"'])(npm|pnpm|yarn|bun|bunx|npx|pnpx|corepack)(?=$|[\s;&|)`"'])/;
const FORMATTER = /(^|[\s;&|(`"'/])(prettier|biome|oxfmt|dprint|rustfmt|gofmt|black)(?=$|[\s;&|)`"'])|\beslint\b[^;&|]*--fix\b|\bruff\s+format\b|\bcargo\s+fmt\b/;
/** A path argument that names a manifest without the literal: `files.read(app.manifest)`, `readFileSync(pkgJsonPath)`. */
const MANIFEST_NAME = /\bmanifest\b|packageJson|pkgJson|package_json/i;
const PM_CONFIG = /(^|[^\w.-])(\.npmrc|\.yarnrc(\.yml)?|bunfig\.toml|pnpm-workspace\.yaml)\b/;
const LOCKFILE = /\b(pnpm-lock\.yaml|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|bun\.lockb?|Cargo\.lock|poetry\.lock|uv\.lock|Pipfile\.lock)\b/;

/** One `shell` call: the node and its command (a string or template). */
interface ShellCall {
  call: SgNode;
  command: SgNode | null;
}

/** `shell("…")`, `shell\`…\``, `shell({ … })\`…\``, with `shell` resolving to `codemod/workflow`. */
function shellCalls(root: SgNode, local: Map<string, ImportBinding>): ShellCall[] {
  const out: ShellCall[] = [];
  const isShell = (call: SgNode) => {
    const callee = calleeOf(call, local);
    return callee !== null && sameModule(callee.module, "codemod/workflow") && callee.name === "shell" && callee.member === null;
  };
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const fn = call.field("function");
    const args = call.field("arguments");
    if (!fn || !args) continue;
    if (fn.kind() === "call_expression" && args.kind() === "template_string" && isShell(fn)) {
      out.push({ call, command: args });
    } else if (isShell(call)) {
      if (args.kind() === "template_string") out.push({ call, command: args });
      else {
        const first = args.child(1);
        if (first && first.kind() !== "object") out.push({ call, command: first });
      }
    }
  }
  return out;
}

/** String literals that flow into a node, a few hops back. */
async function literalsInto(node: SgNode): Promise<string[]> {
  const { sources } = dataflow("typescript");
  const reached = await crawl(sources, node, { maxDepth: 4 });
  const out: string[] = [];
  for (const n of reached.keys()) if (n.kind() === "string" || n.kind() === "template_string") out.push(literalText(n));
  return out;
}

/** What a command says: its literal text, literals flowing into its values, and the enclosing `case` labels. */
async function commandHints(command: SgNode): Promise<{ literal: string; flowed: string[]; cases: string[] }> {
  const literal = command.kind() === "string" || command.kind() === "template_string" ? literalText(command) : "";
  const values = command.kind() === "template_string" ? command.findAll({ rule: { kind: "template_substitution" } }).map((s) => s.child(1)!).filter(Boolean) : command.kind() === "string" ? [] : [command];
  const flowed: string[] = [];
  for (const value of values) flowed.push(...(await literalsInto(value)));
  const cases = command
    .ancestors()
    .filter((a) => a.kind() === "switch_case")
    .map((c) => c.field("value")?.text().replace(/^["'`]|["'`]$/g, "") ?? "");
  return { literal, flowed, cases };
}

/** Name what matched a pattern, and where it came from. */
function matchIn(re: RegExp, hints: { literal: string; flowed: string[]; cases: string[] }): string | null {
  const m = re.exec(hints.literal);
  if (m) return `\`${hints.literal.trim().slice(0, 50)}\``;
  const c = hints.cases.find((t) => re.test(` ${t} `));
  if (c) return `\`${hints.literal.trim().slice(0, 40)}\` under case "${c}"`;
  const f = hints.flowed.find((t) => re.test(` ${t} `));
  if (f) return `\`${hints.literal.trim().slice(0, 40)}\` with "${f.slice(0, 30)}" flowing in`;
  return null;
}

/** Findings for one workflow or model file. */
export async function packageManagerAndFormatter(path: string, root: SgNode, local: Map<string, ImportBinding>): Promise<Finding[]> {
  const findings: Finding[] = [];
  for (const { call, command } of shellCalls(root, local)) {
    if (!command) continue;
    const hints = await commandHints(command);
    const pm = matchIn(PM, hints);
    if (pm) findings.push({ file: path, line: lineOf(call), rule: "no-package-manager-logic", message: `shell runs a package manager: ${pm}: use codemod/deps (dependencies(), dependencyGraph())` });
    const fmt = matchIn(FORMATTER, hints);
    if (fmt) findings.push({ file: path, line: lineOf(call), rule: "no-direct-formatter", message: `shell runs a formatter: ${fmt}: use languageServer(lang).format()` });
  }

  for (const str of root.findAll({ rule: { any: [{ kind: "string" }, { kind: "template_string" }] } })) {
    const text = literalText(str);
    const config = PM_CONFIG.exec(text);
    if (config) {
      findings.push({ file: path, line: lineOf(str), rule: "no-package-manager-logic", message: `names the package-manager config ${config[2]}: codemod/deps reads it (dependencies().packageManager, catalogs())` });
    }
    const m = LOCKFILE.exec(text);
    if (!m) continue;
    const call = str.ancestors().find((a) => a.kind() === "call_expression");
    const callee = call ? calleeOf(call, local) : null;
    const reads = callee && (callee.member === "read" || callee.member === "exists" || callee.member === "list" || /^(readFileSync|readFile|existsSync)$/.test(callee.member ?? callee.base.text()));
    findings.push({
      file: path,
      line: lineOf(str),
      rule: "no-package-manager-logic",
      message: reads ? `reads the lockfile ${m[1]} directly: use codemod/deps (dependencies().packageManager, dependencyGraph())` : `names the lockfile ${m[1]}: lockfiles are codemod/deps' business`,
    });
  }

  findings.push(...(await packageJsonAsJson(path, root)));
  return findings;
}

/** A package.json read whose `JSON.parse` result reaches `JSON.stringify` or a write. */
async function packageJsonAsJson(path: string, root: SgNode): Promise<Finding[]> {
  const findings: Finding[] = [];
  const { sources, uses, calls } = dataflow("typescript");
  for (const parse of root.findAll({ rule: { pattern: "JSON.parse($A)" } })) {
    const arg = parse.getMatch("A")!;
    const back = await crawl(sources, arg, { maxDepth: 5 });
    const reached = [arg, ...back.keys()];
    const literal = reached.find((n) => /package\.json/.test(n.kind() === "string" ? n.text() : n.kind() === "call_expression" || n.kind() === "subscript_expression" ? n.text() : ""));
    const named = literal ? null : reached.find((n) => n.kind() === "call_expression" && MANIFEST_NAME.test(n.field("arguments")?.text() ?? ""));
    const read = literal ?? named;
    if (!read) continue;
    const forward = await crawl([uses, calls], parse, { maxDepth: 10 });
    let sink: SgNode | null = null;
    for (const n of forward.keys()) {
      const host = [n, ...n.ancestors().slice(0, 3)].find((a) => a.kind() === "call_expression" && /^(JSON\.stringify|[\w.]+\.write|createFile|replace)\(/.test(a.text()));
      if (host) {
        sink = host;
        break;
      }
    }
    if (!sink) continue;
    findings.push({
      file: path,
      line: lineOf(parse),
      rule: "no-package-manager-logic",
      message: `edits package.json as JSON text${named ? " (read by name)" : ""}: ${read.text().slice(0, 40)} → JSON.parse (line ${lineOf(parse)}) → ${sink.text().split("(")[0]} (line ${lineOf(sink)}): use codemod/deps (add/bump/remove/rename)`,
    });
  }
  return findings;
}
