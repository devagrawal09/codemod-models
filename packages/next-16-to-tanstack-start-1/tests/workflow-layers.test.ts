import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, isAbsolute, join, normalize, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";

const pkg = fileURLToPath(new URL("../", import.meta.url));
const packageName = JSON.parse(readFileSync(join(pkg, "package.json"), "utf8")).name + "/";
const entry = "workflow.ts";
const leaves = ["format-written.ts", "stand-ins.generated.ts", "jest-setup.ts", "jest-plain-plan.ts", "sort-imports.ts", "tsconfig-paths.ts"];
const configPath = join(pkg, "tsconfig.json");
const diagnostic = (d: ts.Diagnostic) => ts.flattenDiagnosticMessageText(d.messageText, "\n");
const config = ts.readConfigFile(configPath, ts.sys.readFile);
assert.ok(!config.error, config.error && diagnostic(config.error));
const { options, errors } = ts.parseJsonConfigFileContent(config.config, ts.sys, pkg, undefined, configPath);
assert.deepEqual(errors.map(diagnostic), []);
const resolutionCache = ts.createModuleResolutionCache(pkg, file => file, options);

function localImport(file: string, name: string): string | null {
  // Honor tsconfig paths/baseUrl (including extends) before trying a literal path.
  const resolved = ts.resolveModuleName(name, join(pkg, file), options, ts.sys, resolutionCache).resolvedModule;
  if (resolved) {
    const path = relative(pkg, resolved.resolvedFileName);
    if (!path.startsWith("../") && !isAbsolute(path) && !path.startsWith("node_modules/")) return path;
  }
  const local = name.startsWith(".") ? join(dirname(file), name)
    : name.startsWith(packageName) ? name.slice(packageName.length)
    : isAbsolute(name) ? relative(pkg, name)
    : null;
  if (local === null) return null;
  const base = normalize(local);
  return [base, `${base}.ts`, join(base, "index.ts")].find(path => existsSync(join(pkg, path)) && path.endsWith(".ts")) ?? base;
}

function localImports(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(join(pkg, file), "utf8"), ts.ScriptTarget.Latest, true);
  const imports: string[] = [];
  const visit = (node: ts.Node) => {
    let specifier: ts.Node | undefined;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) specifier = node.moduleSpecifier;
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) specifier = node.argument.literal;
    else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) specifier = node.moduleReference.expression;
    else if (ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText(source) === "require")) {
      specifier = node.arguments[0];
      assert.ok(specifier && ts.isStringLiteralLike(specifier), `${file} has a non-literal dynamic import`);
    }
    if (specifier && ts.isStringLiteralLike(specifier)) {
      const local = localImport(file, specifier.text);
      if (local !== null) imports.push(local);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return imports;
}

test("workflow modules import only earlier layers; the entry point is never imported", () => {
  const order = [...readFileSync(join(pkg, entry), "utf8").matchAll(/^\/\/   (migration\/\S+\.ts|workflow\.ts) /gm)]
    .map(match => match[1]);
  assert.equal(order.at(-1), entry, "the entry point must be last in the declared order");
  assert.equal(new Set(order).size, order.length, "duplicate layer");
  assert.deepEqual(
    order.filter(file => file !== entry).sort(),
    readdirSync(join(pkg, "migration"), { recursive: true }).filter(file => file.endsWith(".ts"))
      .map(file => `migration/${file}`).sort(),
    "every generated helper belongs to the declared graph",
  );

  const rank = new Map([...leaves.map(file => [file, -1] as const), ...order.map((file, i) => [file, i] as const)]);
  const graph = new Map([...rank.keys()].map(file => [file, localImports(file)]));
  const checked = new Set<string>();
  function walk(file: string, chain: string[] = []) {
    assert.ok(!chain.includes(file), `import cycle: ${[...chain, file].join(" → ")}`);
    if (checked.has(file)) return;
    for (const dep of graph.get(file) ?? []) {
      assert.notEqual(dep, entry, `${file} imports the workflow entry point`);
      assert.ok(rank.has(dep), `${file} imports an undeclared layer: ${dep}`);
      walk(dep, [...chain, file]);
      assert.ok((rank.get(dep) ?? Infinity) < (rank.get(file) ?? -Infinity),
        `${file} → ${dep} goes against the declared order`);
    }
    checked.add(file);
  }
  for (const file of graph.keys()) walk(file);
});
