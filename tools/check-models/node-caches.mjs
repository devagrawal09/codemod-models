import { fileURLToPath } from "node:url";
import { join, relative } from "node:path";
import ts from "typescript";

/** Finds AST handles held by a module binding, directly or inside a container. */
export function nodeCaches(program, sources) {
  const checker = program.getTypeChecker();
  const findings = [];

  function holdsNode(type, seen = new Set()) {
    if (seen.has(type)) return false;
    seen.add(type);
    if (type.isUnionOrIntersection()) return type.types.some((t) => holdsNode(t, seen));
    if (!(type.flags & ts.TypeFlags.Object)) return false;
    const symbol = type.getSymbol();
    if (["SgNode", "SgRoot"].includes(symbol?.name) &&
        symbol.declarations?.some((d) => /\/codemod\/.*\/ast-grep\.d\.ts$/.test(d.getSourceFile().fileName))) return true;
    if (type.objectFlags & ts.ObjectFlags.Reference &&
        checker.getTypeArguments(type).some((t) => holdsNode(t, seen))) return true;
    // Ignore the standard library's methods and their generic machinery.
    if (symbol?.declarations?.some((d) => program.isSourceFileDefaultLibrary(d.getSourceFile()))) return false;
    return checker.getIndexInfosOfType(type).some(({ type: t }) => holdsNode(t, seen)) ||
      type.getProperties().some((p) => p.valueDeclaration &&
        holdsNode(checker.getTypeOfSymbolAtLocation(p, p.valueDeclaration), seen));
  }

  for (const source of sources) {
    const bindings = new Map();
    function addBinding(name, initializer) {
      if (!ts.isIdentifier(name)) {
        for (const element of name.elements) if (ts.isBindingElement(element)) addBinding(element.name);
        return;
      }
      const symbol = checker.getSymbolAtLocation(name);
      if (!symbol) return;
      bindings.set(symbol, null);
      if (holdsNode(checker.getTypeAtLocation(name)) ||
          (initializer && holdsNode(checker.getTypeAtLocation(initializer)))) bindings.set(symbol, name);
    }
    for (const stmt of source.statements) {
      if (!ts.isVariableStatement(stmt)) continue;
      for (const { name, initializer } of stmt.declarationList.declarations) addBinding(name, initializer);
    }

    // Unparameterized maps and object properties can hide a node behind `any`.
    function writtenBinding(target) {
      while (ts.isPropertyAccessExpression(target) || ts.isElementAccessExpression(target)) target = target.expression;
      const symbol = ts.isIdentifier(target) && checker.getSymbolAtLocation(target);
      if (symbol && bindings.has(symbol) && !bindings.get(symbol)) {
        bindings.set(symbol, symbol.valueDeclaration.name);
      }
    }
    function visit(node) {
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
          ["set", "add", "push", "unshift"].includes(node.expression.name.text) &&
          node.arguments.some((arg) => holdsNode(checker.getTypeAtLocation(arg)))) {
        writtenBinding(node.expression.expression);
      }
      if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
          holdsNode(checker.getTypeAtLocation(node.right))) writtenBinding(node.left);
      ts.forEachChild(node, visit);
    }
    ts.forEachChild(source, visit);
    for (const name of bindings.values()) {
      if (!name) continue;
      const { line } = source.getLineAndCharacterOfPosition(name.getStart(source));
      findings.push({ file: source.fileName, line: line + 1, name: name.text });
    }
  }
  return findings;
}

export function check(root) {
  const types = join(root, "node_modules/codemod/types/index.d.ts");
  if (!ts.sys.fileExists(types)) throw new Error("Install the workspace dependencies before checking model caches");
  const files = ts.sys.readDirectory(join(root, "packages"), [".ts", ".mts", ".cts", ".tsx"], [
    "**/node_modules/**", "**/fixtures/**", "**/tests/**", "**/examples/**", "**/*.d.ts",
  ]);
  const program = ts.createProgram(
    [...files, types],
    { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.NodeNext, strict: true, skipLibCheck: true, types: [] },
  );
  return nodeCaches(program, files.map((file) => program.getSourceFile(file)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const findings = check(root);
  for (const { file, line, name } of findings) {
    console.error(`${relative(root, file)}:${line}  no-module-node-caches  ${name} holds AST handles; scope it to the analysis or store stable data instead`);
  }
  if (findings.length) process.exitCode = 1;
}
