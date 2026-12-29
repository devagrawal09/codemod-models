// Carry the app's existing full-tree build ignores to Nitro's .output, not to authored files.
import { files } from "codemod/files";
import { parse } from "codemod/ast-grep";
import type { SgNode } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";
import { propertyName, stringValue } from "@codemod-models/next-16";
import { eslintLists, unwrap } from "@codemod-models/eslint-9";
import type { Flag } from "@codemod-models/next-16";
import { specifierStrings } from "./shared.ts";

const LINE_FILES = [".gitignore", ".dockerignore", ".prettierignore", ".eslintignore"];
const ESLINT = ["js", "mjs", "cjs", "ts", "mts", "cts"].map(ext => `eslint.config.${ext}`);
const CONFIG_FILES = [...ESLINT, "biome.json", "biome.jsonc", ".oxlintrc.json"];

const named = (node: SgNode | null | undefined) =>
  node?.children().filter(child => child.isNamed() && child.kind() !== "comment") ?? [];
const keyOf = (pair: SgNode) => propertyName(pair.field("key"));
const isMemberOf = (object: SgNode, key: string) => named(object).findLast(node => node.kind() === "pair" && keyOf(node) === key)?.field("value");

/** Mirror literal whole-directory patterns only, not subpaths, escaped names, or rule/include keys. */
function forOutput(pattern: string, appPrefix: string): string | null {
  if (/[\\[\]{}]/.test(pattern)) return null;
  const negation = /^!{1,2}/.exec(pattern)?.[0] ?? "";
  const path = pattern.slice(negation.length);
  const match = /^(.*\/)?\.next(\/\*{0,2})?$/.exec(path);
  if (!match) return null;
  const prefix = match[1] ?? "";
  // A literal directory is evidence only for that exact app. Narrow recursive
  // workspace globs to its output, without hiding a sibling's files.
  if (prefix !== "**/" && prefix !== appPrefix && prefix !== `/${appPrefix}`) return null;
  if (appPrefix && /[^a-zA-Z0-9_./-]/.test(appPrefix)) return null;
  const scope = prefix === "**/" ? appPrefix : prefix;
  return `${negation}${scope}.output${match[2] ?? ""}`;
}

const buildPath = /(?:^|\/)\.(?:next|output)(?:\/|$)/;

function exception(pattern: string): boolean {
  return pattern.startsWith("!") && buildPath.test(pattern.slice(1));
}

function withLines(text: string, file: string, flagged: Flag[], appPrefix: string): string {
  const lines = text.split("\n");
  // Preserve CRLF, leading/trailing whitespace and ordering. A leading space in a glob can be significant.
  const patterns = lines.map(line => line.trimEnd());
  const present = new Set(patterns);
  if (patterns.some(exception)) {
    const first = patterns.findIndex(pattern => !pattern.startsWith("!") && !pattern.startsWith("#") && forOutput(pattern, appPrefix) !== null);
    if (first !== -1) flagged.push({
      file, line: first + 1,
      why: "this ignore list has exceptions for .next or .output; carry the build output policy to .output by hand rather than ignoring an excepted path",
    });
    return text;
  }
  return lines.flatMap((line, at) => {
    const pattern = patterns[at]!;
    if (/^\s|^[#!]/.test(pattern)) return [line];
    const candidate = forOutput(pattern, appPrefix);
    if (!candidate || present.has(candidate)) return [line];
    // Git-style unanchored directory patterns apply at every depth. Docker
    // already treats a bare name as relative to the build context root.
    const added = !file.endsWith(".dockerignore") && candidate.startsWith(".output") ? `/${candidate}` : candidate;
    if (present.has(added)) return [line];
    present.add(added);
    return [line, added + line.slice(pattern.length)];
  }).join("\n");
}

type List = { node: SgNode; mode: "ignore" | "negative-include" };
const start = (node: SgNode) => node.range().start.index;

function jsonLists(top: SgNode, file: string): List[] {
  const lists: List[] = [];
  const add = (node: SgNode | null | undefined, mode: List["mode"]) => {
    if (node?.kind() === "array") lists.push({ node, mode });
  };
  if (file.endsWith(".oxlintrc.json")) add(isMemberOf(top, "ignorePatterns"), "ignore");
  else for (const key of ["files", "linter", "formatter", "assist", "organizeImports"]) {
    const section = isMemberOf(top, key);
    if (section?.kind() !== "object") continue;
    add(isMemberOf(section, "ignore"), "ignore"); // Biome 1
    add(isMemberOf(section, "includes"), "negative-include"); // Biome 2: ! (or !!) excludes from the read set.
  }
  return lists;
}

const normalizeEslintPattern = (pattern: string) => pattern.replace(/^(!?)\.\//, "$1");
const manualList = "this ignore list has computed patterns or exceptions; check how to extend its .next policy to .output by hand";

function eslintOutputPattern(pattern: string, appPrefix: string): string | null {
  // ESLint's `/**/*` ignores contents without pruning the parent directory.
  // Keep that distinction; the exception proof still applies to either form.
  if (!pattern.endsWith("/**/*")) return forOutput(pattern, appPrefix);
  const parent = forOutput(pattern.slice(0, -2), appPrefix);
  return parent === null ? null : `${parent}/*`;
}

/** A global exception can affect another list, including directory traversal.
 * Only dismiss one when its literal first segment is outside both build roots. */
function mayExceptBuild(pattern: string, appPrefix: string, basePath: boolean): boolean {
  if (!pattern.startsWith("!")) return false;
  if (basePath || pattern.includes("..")) return true;
  const first = pattern.replace(/^!+(?:\.\/)?/, "").split("/")[0]!.toLowerCase();
  return !/^[\w.-]+$/.test(first) || first === "." || first === ".." ||
    (appPrefix ? first === appPrefix.split("/")[0]!.toLowerCase() : first === ".next" || first === ".output");
}

function withEslintLiterals(root: SgNode, text: string, path: string, flagged: Flag[], appPrefix: string): string {
  const { lists, opaque } = eslintLists(root, new Set([
    "eslint-config-next", "eslint-config-next/core-web-vitals", "eslint-config-next/typescript",
  ]));
  const data = lists.map(list => {
    const patterns = list.entries.map(entry => ({ entry, pattern: normalizeEslintPattern(stringValue(unwrap(entry))!) }));
    const exceptions = patterns.some(({ pattern }) => mayExceptBuild(pattern, appPrefix, list.basePath));
    return { ...list, patterns, exceptions };
  });
  const globalIssue = opaque ?? (data.some(list => list.global && (list.computed || list.exceptions))
    ? "another global ignore may contain computed patterns or exceptions" : undefined);
  const covered = (pattern: string) => {
    const name = pattern.replace(/(?:\/\*\*\/\*|\/\*{0,2})$/, "");
    return name === `${appPrefix}.output` || name === "**/.output";
  };
  let outputIgnored = !globalIssue && data.some(list => list.global && !list.review &&
    list.patterns.some(({ pattern }) => covered(pattern)));
  // A pattern can reach multiple lists through spreads. One unproved use bars editing
  // the shared literal, even when another occurrence would be safe in isolation.
  const blockedEntries = new Set(data.flatMap(({ patterns, computed, review }) =>
    computed || review ? patterns.map(({ entry }) => start(entry)) : []));
  const edits = [];
  const edited = new Set<number>();
  const reported = new Set<number>();
  const safePrefix = !/[^a-zA-Z0-9_./-]/.test(appPrefix) && !appPrefix.split("/").some(part => part === "." || part === "..");
  const outputGlob = safePrefix ? JSON.stringify(`${appPrefix}.output/**`) : null;
  for (const { patterns, global, basePath, review, computed, exceptions } of data) {
    const present = new Set(patterns.map(({ pattern }) => pattern));
    for (const { entry, pattern } of patterns) {
      if (pattern.startsWith("!")) continue;
      // For a basePath, point at an otherwise recognizable .next policy without assuming where it applies.
      const added = (safePrefix ? eslintOutputPattern(pattern, appPrefix) : null) ??
        (basePath || !safePrefix ? eslintOutputPattern(pattern, "") : null);
      if (!added || edited.has(start(entry))) continue;
      const issue = review ?? (!safePrefix ? "the selected app path needs glob escaping"
        : pattern.startsWith("/") ? "ESLint patterns are relative to the config directory"
        : globalIssue ?? (blockedEntries.has(start(entry)) ? "the pattern is shared with an unproved ignore list" : undefined));
      if (computed || exceptions || issue) {
        if (reported.has(start(entry))) continue;
        reported.add(start(entry));
        const why = computed || exceptions ? manualList
          : outputGlob && global && !review && !pattern.startsWith("/")
            ? `the build ignore was left unchanged (${issue}); check the exported flat config for global exceptions first. If none apply, add { ignores: [${outputGlob}] } beside the current global ignore. The /** pattern prunes the directory and can hide files a later negation keeps`
            : `the .next ignore was left unchanged (${issue}); review how to carry only the build output policy to .output without dropping authored lint checks`;
        flagged.push({ file: path, line: entry.range().start.line + 1, why });
        continue;
      }
      if (present.has(added)) continue;
      present.add(added);
      edited.add(start(entry));
      if (covered(added)) outputIgnored = true;
      const quote = unwrap(entry)!.text()[0]!;
      edits.push(replace(entry, `${entry.text()}, ${quote}${added}${quote}`));
    }
  }
  const nextConfig = specifierStrings(root).find(node => /^eslint-config-next(?:\/|$)/.test(stringValue(node) ?? ""));
  if (nextConfig && !outputIgnored) flagged.push({
    file: path, line: nextConfig.range().start.line + 1,
    why: 'eslint-config-next ignores .next by itself, but a global .output ignore could not be proved: ESLint reads the bundles unless excluded. ' +
      (outputGlob ? `Check the exported config for a global ignore such as { ignores: [${outputGlob}] }`
        : "Check the exported config for a literal global ignore of only the selected app's .output directory"),
  });
  return edits.length ? root.commitEdits(edits) : text;
}

function withLiterals(text: string, path: string, eslint: boolean, flagged: Flag[], appPrefix: string): string {
  const root = parse({ text, path }, { language: !eslint ? "json" : /\.[cm]?ts$/.test(path) ? "typescript" : "javascript" }).root();
  if (eslint) return withEslintLiterals(root, text, path, flagged, appPrefix);
  const object = named(root).find(node => node.kind() === "object");
  const lists = object ? jsonLists(object, path) : [];
  const edits = [];
  for (const { node, mode } of lists) {
    const entries = named(node);
    const literal = (entry: SgNode) => entry.kind() === "string" ? entry.text().slice(1, -1) : null;
    const present = new Set(entries.map(literal));
    const uncertain = entries.some(entry => literal(entry) === null);
    for (const entry of entries) {
      const pattern = literal(entry);
      if (pattern === null || pattern.startsWith("!") !== (mode === "negative-include")) continue;
      const added = forOutput(pattern, appPrefix);
      if (!added || present.has(added)) continue;
      const hasException = [...present].some(value => value !== null &&
        (mode === "ignore" ? exception(value) : !value.startsWith("!") && buildPath.test(value)));
      if (uncertain || hasException) {
        flagged.push({ file: path, line: entry.range().start.line + 1, why: manualList });
        continue;
      }
      present.add(added);
      const quote = entry.text()[0]!;
      edits.push(replace(entry, `${entry.text()}, ${quote}${added}${quote}`));
    }
  }
  return edits.length ? root.commitEdits(edits) : text;
}

export function outputIgnores(appDir: string): { replaced: { path: string; text: string }[]; flagged: Flag[] } {
  const replaced: { path: string; text: string }[] = [];
  const flagged: Flag[] = [];
  const dirs = [...new Set(["", appDir === "." || appDir === "" ? "" : `${appDir}/`])];
  for (const dir of dirs) for (const name of [...LINE_FILES, ...CONFIG_FILES]) {
    const path = `${dir}${name}`;
    if (!files.exists(path)) continue;
    const text = files.read(path);
    const appPrefix = dir || !appDir || appDir === "." ? "" : `${appDir}/`;
    const next = LINE_FILES.includes(name) ? withLines(text, path, flagged, appPrefix) : withLiterals(text, path, ESLINT.includes(name), flagged, appPrefix);
    if (next !== text) replaced.push({ path, text: next });
  }
  return { replaced, flagged };
}
