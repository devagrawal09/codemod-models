// A shell step gets a list of paths, not an ESLint file pattern. Do not ask
// ESLint to discover files, and reject links in every path component.
const LITERAL_FILES = String.raw`
const { createRequire } = require("node:module");
const { constants, lstatSync, readFileSync, realpathSync, writeFileSync } = require("node:fs");
const { dirname, join, relative, sep } = require("node:path");
const root = realpathSync(process.cwd());
const displayed = (path) => relative(root, path).split(sep).join("/");
function localFile(name) {
  const parts = name.split("/");
  if (parts.some(part => !part || part === "." || part === ".." || /[\\:\0]/.test(part))) return null;
  let path = root;
  for (const [i, part] of parts.entries()) {
    path = join(path, part);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (!stat) return null;
    if (i < parts.length - 1) {
      if (!stat.isDirectory()) return null;
    } else if (!stat.isFile() || stat.nlink !== 1) return null;
  }
  return path;
}
function applyOutput(name, path, before, after) {
  if (after === undefined || before === after) return false;
  if (localFile(name) !== path || readFileSync(path, "utf8") !== before)
    throw new Error(name + " changed during ESLint finalization");
  writeFileSync(path, after, { flag: constants.O_WRONLY | constants.O_TRUNC | (constants.O_NOFOLLOW || 0) });
  return true;
}
`;

// Respect the project's existing simple-import-sort groups, including custom
// aliases. No blanket eslint --fix: other rules may change application code.
export const SORT_WRITTEN_IMPORTS = LITERAL_FILES + `
const report = (outcome) => console.log("NEXT_IMPORT_SORT=" + JSON.stringify(outcome));
async function main() {
  const [, dir, ...written] = process.argv;
  const manifest = localFile(dir === "." ? "package.json" : dir + "/package.json");
  if (!manifest) return report({ files: [] });
  const { ESLint } = createRequire(manifest)("eslint");
  const eslint = new ESLint({ cwd: dirname(manifest), fix: message => message.ruleId === "simple-import-sort/imports" });
  const changes = [];
  for (const name of new Set(written)) {
    const path = localFile(name);
    if (!path) continue;
    const text = readFileSync(path, "utf8");
    const [result] = await eslint.lintText(text, { filePath: path, warnIgnored: false });
    if (result?.filePath === path) changes.push({ name, path, text, output: result.output });
  }
  const changed = changes.filter(({ name, path, text, output }) => applyOutput(name, path, text, output))
    .map(({ path }) => displayed(path)).sort();
  console.log("Sorted imports in " + changed.length + " migrated files.");
  report({ files: changed });
}
main().catch((error) => {
  console.warn("Import sorting skipped: " + error.message);
  report({ files: [], skipped: String(error.message ?? error) });
});
`;

// Run only the installed project's flat config. Use an in-target absolute
// config file with that directory as cwd, so its files/ignores keep their base.
// Work on real files, not a processor's virtual sources.
export const STYLE_NEW_STAND_INS = LITERAL_FILES + String.raw`
const configNames = [
  "eslint.config.js", "eslint.config.mjs", "eslint.config.cjs",
  "eslint.config.ts", "eslint.config.mts", "eslint.config.cts",
];
const report = (outcome) => console.log("NEXT_GENERATED_STYLE=" + JSON.stringify(outcome));

function configFor(path) {
  for (let dir = dirname(path); ; dir = dirname(dir)) {
    for (const name of configNames) {
      const file = join(dir, name);
      if (lstatSync(file, { throwIfNoEntry: false }))
        return localFile(displayed(file));
    }
    if (dir === root) return null;
  }
}

// Compare a fixed program to the input without assuming that a bound import
// is harmless. No changes to require/re-export/other statements, no movement
// across bare imports, CSS imports or comments, and only a permutation of
// complete declarations within each eligible block. By default, within each
// block, even the order of bound runtime imports must be unchanged.
function importSections(ts, path, text, allowRuntime) {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  if (source.parseDiagnostics.length) return null;
  const sections = [];
  let block = [], runtime = [], end = 0;
  function flush() {
    if (block.length) sections.push(["imports", block.sort(), runtime]);
    block = [];
    runtime = [];
  }
  for (const [index, node] of source.statements.entries()) {
    const start = node.getStart(source);
    const gap = text.slice(end, start);
    if (gap.trim()) {
      flush();
      sections.push(["trivia", gap]);
    }
    end = node.end;
    const following = source.statements[index + 1]?.getStart(source) ?? text.length;
    const trailing = text.slice(end, following);
    const code = text.slice(start, end);
    const clause = ts.isImportDeclaration(node) ? node.importClause : undefined;
    const bound = clause && (clause.name || (clause.namedBindings &&
      (!ts.isNamedImports(clause.namedBindings) || clause.namedBindings.elements.length)));
    // A pragma or trailing comment must still address the same declaration.
    // Keep both neighbours of non-whitespace trivia fixed.
    if (bound && !gap.trim() && !trailing.trim() && ts.isStringLiteral(node.moduleSpecifier) &&
        !node.attributes && !node.assertClause && !/\/\/|\/\*/.test(code) &&
        !/\.(?:css|less|s[ac]ss|styl)(?:[?#]|$)/i.test(node.moduleSpecifier.text)) {
      block.push(code);
      if (!allowRuntime && !clause.isTypeOnly) runtime.push(code);
    } else {
      flush();
      sections.push(["statement", code]);
    }
  }
  flush();
  if (text.slice(end).trim()) sections.push(["trivia", text.slice(end)]);
  return JSON.stringify(sections);
}

async function safeImportOrder(ts, path, text, lint, allowRuntime) {
  const signature = code => importSections(ts, path, code, allowRuntime);
  const expected = signature(text);
  if (expected === null) return text;
  // ESLint reports ranges excluding the BOM. Check each real proposal before
  // applying a non-overlapping batch, so one blocked move does not prevent
  // an independent safe fix elsewhere in the same file.
  const bom = text.startsWith("\uFEFF") ? 1 : 0;
  for (let pass = 0; pass < 10; pass++) {
    const result = await lint(text);
    if (result?.filePath !== path || result.messages.some(message => message.fatal)) break;
    const fixes = result.messages.filter(message => message.ruleId === "import/order" && message.fix)
      .map(({ fix }) => fix).sort((a, b) => a.range[0] - b.range[0] || a.range[1] - b.range[1]);
    let next = "", lastEnd = -1;
    for (const fix of fixes) {
      const [start, end] = fix.range.map(offset => offset + bom);
      if (start <= lastEnd || start < bom || end < start || end > text.length) continue;
      const head = text.slice(0, start), tail = text.slice(end);
      if (signature(head + fix.text + tail) !== expected) continue;
      next += text.slice(Math.max(lastEnd, 0), start) + fix.text;
      lastEnd = end;
    }
    next += text.slice(Math.max(lastEnd, 0));
    if (next === text || signature(next) !== expected) break;
    text = next;
  }
  return text;
}

async function main() {
  const [, dir, app, order, ...written] = process.argv;
  const outcome = { files: [], remaining: [] };
  if (process.env.ESLINT_USE_FLAT_CONFIG === "false") return report(outcome);
  const manifest = localFile(dir === "." ? "package.json" : dir + "/package.json");
  const appManifest = localFile(app === "." ? "package.json" : app + "/package.json");
  if (!manifest || !appManifest) return report(outcome);
  const ownedPrefix = (app === "." ? "" : app + "/") + "src/start/";
  const candidates = [];
  for (const name of new Set(written)) {
    if (!name.startsWith(ownedPrefix) || !/\.[cm]?[jt]sx?$/.test(name)) continue;
    const path = localFile(name);
    if (!path) continue;
    const config = configFor(path);
    if (config) candidates.push({ name, path, config });
  }
  if (!candidates.length) return report(outcome);
  const requireHere = createRequire(manifest);
  const { loadESLint } = requireHere("eslint");
  if (typeof loadESLint !== "function") return report(outcome);
  const ESLint = await loadESLint({ useFlatConfig: true });
  // ESLint 9 normally discovers config from cwd, ESLint 10 from each file.
  // Don't choose between conflicting configs for a 9.x project's lint command.
  const configAtCwd = configFor(manifest);
  const fromFile = Number(ESLint.version.split(".")[0]) >= 10;
  const requireApp = createRequire(appManifest);
  let ts;
  try { ts = requireApp("typescript"); } catch (error) {
    if (error.code !== "MODULE_NOT_FOUND") throw error;
  }
  const configs = new Map();
  const changes = [];
  for (const { name, path, config } of candidates) {
    if (!fromFile && config !== configAtCwd) continue;
    if (!configs.has(config)) {
      const instance = rule => new ESLint({
        cwd: dirname(config), overrideConfigFile: config,
        fix: rule ? message => message.ruleId === rule : false,
      });
      configs.set(config, { check: instance(), quotes: instance("quotes") });
    }
    const { check, quotes } = configs.get(config);
    const effective = await check.calculateConfigForFile(path);
    if (!effective || effective.processor) continue;
    const enabled = rule => Boolean(effective.rules?.[rule]?.[0]);
    const useOrder = order !== "off" && enabled("import/order");
    if (!enabled("quotes") && !useOrder) continue;
    const text = readFileSync(path, "utf8");
    const lint = async (eslint, code) => (await eslint.lintText(code, { filePath: path, warnIgnored: false }))[0];
    let output = text;
    if (enabled("quotes")) {
      const fixed = await lint(quotes, output);
      if (fixed?.filePath === path && fixed.output !== undefined && !fixed.messages.some(message => message.fatal))
        output = fixed.output;
    }
    if (ts && useOrder)
      output = await safeImportOrder(ts, path, output, code => lint(check, code), order === "explicit");
    const final = await lint(check, output);
    for (const { ruleId, line, message } of final?.messages ?? []) {
      if (ruleId === "quotes" || (useOrder && ruleId === "import/order"))
        outcome.remaining.push({ file: name, line, rule: ruleId, message });
    }
    changes.push({ name, path, text, output });
  }
  outcome.files = changes.filter(({ name, path, text, output }) => applyOutput(name, path, text, output))
    .map(({ path }) => displayed(path)).sort();
  report(outcome);
}
main().catch((error) => {
  console.warn("Generated ESLint style fixes skipped: " + error.message);
  report({ files: [], remaining: [], skipped: String(error.message ?? error) });
});
`;

export function importSortOutcome(stdout: string): { files: string[]; skipped?: string } {
  const line = stdout.split("\n").find((line) => line.startsWith("NEXT_IMPORT_SORT="));
  if (!line) return { files: [], skipped: "ESLint reported no import-sort outcome" };
  return JSON.parse(line.slice("NEXT_IMPORT_SORT=".length));
}

export function generatedStyleOutcome(stdout: string): {
  files: string[];
  remaining: { file: string; line?: number; rule: string; message: string }[];
  skipped?: string;
} {
  const prefix = "NEXT_GENERATED_STYLE=";
  const line = stdout.split("\n").findLast((line) => line.startsWith(prefix));
  return line ? JSON.parse(line.slice(prefix.length))
    : { files: [], remaining: [], skipped: "ESLint reported no generated-style outcome" };
}
