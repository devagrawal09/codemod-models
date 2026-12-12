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
    function unwrap(node) {
      while (node && (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node))) node = node.expression;
      return node;
    }

    // A module-level IIFE can hide state in a closure it returns. Look for
    // references to the IIFE's own declarations from those closures, not
    // one-time scratch locals or locals inside the returned function.
    function addIifeBindings(initializer) {
      const call = unwrap(initializer);
      if (!call || !ts.isCallExpression(call)) return;
      const fn = unwrap(call.expression);
      if (!ts.isArrowFunction(fn) && !ts.isFunctionExpression(fn)) return;
      const locals = new Map();
      const returns = [];
      function collect(node) {
        if (ts.isFunctionLike(node)) {
          if (ts.isFunctionDeclaration(node) && node.name) locals.set(checker.getSymbolAtLocation(node.name), node);
          return;
        }
        if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) locals.set(checker.getSymbolAtLocation(node.name), node);
        if (ts.isReturnStatement(node) && node.expression) returns.push(node.expression);
        ts.forEachChild(node, collect);
      }
      if (ts.isBlock(fn.body)) collect(fn.body);
      else returns.push(fn.body);

      const seen = new Set();
      function returned(node) {
        if (seen.has(node)) return;
        seen.add(node);
        if (ts.isIdentifier(node)) {
          const local = locals.get(checker.getSymbolAtLocation(node));
          if (local && ts.isFunctionDeclaration(local)) captures(local);
          else if (local?.initializer) returned(local.initializer);
          return;
        }
        if (ts.isFunctionLike(node)) captures(node);
        else if (!ts.isCallExpression(node)) ts.forEachChild(node, returned);
      }
      function captures(node) {
        if (ts.isIdentifier(node)) {
          const local = locals.get(checker.getSymbolAtLocation(node));
          if (local && ts.isVariableDeclaration(local)) addBinding(local.name, local.initializer);
        }
        ts.forEachChild(node, captures);
      }
      for (const expression of returns) returned(expression);
    }

    for (const stmt of source.statements) {
      if (ts.isVariableStatement(stmt)) {
        for (const { name, initializer } of stmt.declarationList.declarations) {
          addBinding(name, initializer);
          addIifeBindings(initializer);
        }
      } else if (ts.isClassDeclaration(stmt)) {
        for (const member of stmt.members) {
          if (ts.isPropertyDeclaration(member) && ts.isIdentifier(member.name) &&
              member.modifiers?.some((m) => m.kind === ts.SyntaxKind.StaticKeyword)) addBinding(member.name, member.initializer);
        }
      }
    }

    // Unparameterized maps and object properties can hide a node behind `any`.
    function writtenBinding(target) {
      for (;;) {
        const symbol = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(target) ? target.name : target);
        if (symbol && bindings.has(symbol)) {
          if (!bindings.get(symbol)) bindings.set(symbol, symbol.valueDeclaration.name);
          return;
        }
        if (!ts.isPropertyAccessExpression(target) && !ts.isElementAccessExpression(target)) return;
        target = target.expression;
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
