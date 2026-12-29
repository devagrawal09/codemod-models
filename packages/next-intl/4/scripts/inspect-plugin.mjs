import { createHash } from "node:crypto";
import { readFileSync, lstatSync } from "node:fs";
import { isBuiltin } from "node:module";
import { join, posix } from "node:path";
import ts from "typescript";

export const entries = {
  require: "dist/cjs/development/plugin.cjs",
  development: "dist/esm/development/plugin.js",
  production: "dist/esm/production/plugin.js",
};

export const digest = text => createHash("sha256").update(text).digest("hex");

// The model compares the installed export object including property order.
// `default` before `require` or `development` changes Node's resolution.
export function pluginExport(types) {
  return {
    import: { types, development: `./${entries.development}`, default: `./${entries.production}` },
    require: { types: "./plugin.d.cts", default: `./${entries.require}` },
    default: `./${entries.production}`,
  };
}

export function inspectPlugin(root, entryPaths = Object.values(entries), packageKind = "plugin") {
  const files = new Map();
  const external = new Map();
  const deferred = new Set();
  const ownership = new Set();
  const writes = new Set();
  const problems = new Set();

  function literal(node) {
    if (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) return node.text;
    if (node && ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const left = literal(node.left);
      const right = literal(node.right);
      if (left !== undefined && right !== undefined) return left + right;
    }
  }

  function visit(path) {
    if (files.has(path)) return;
    const pathPattern = packageKind === "plugin"
      ? /^dist\/(?:cjs|esm)\/(?:development|production)\/[\w./-]+\.(js|cjs)$/
      : /^dist\/[\w-]+\.mjs$/;
    if (!pathPattern.test(path))
      throw new Error(`Unproved internal module path: ${path}`);
    const filename = join(root, path);
    if (!lstatSync(filename).isFile()) throw new Error(`Not an ordinary file: ${path}`);
    const bytes = readFileSync(filename);
    const text = bytes.toString("utf8");
    if (!Buffer.from(text).equals(bytes)) throw new Error(`Invalid UTF-8: ${path}`);
    files.set(path, digest(bytes));
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    if (source.parseDiagnostics.length) throw new Error(`Cannot parse ${path}`);
    const codecResolvers = new Set(["resolveCodec"]);
    const requireFactories = new Set(["createRequire"]);
    const requireNames = new Map();
    for (const node of source.statements) {
      if (ts.isImportDeclaration(node) && ["module", "node:module"].includes(literal(node.moduleSpecifier))) {
        const names = node.importClause?.namedBindings;
        if (names && ts.isNamedImports(names)) {
          for (const name of names.elements) {
            if ((name.propertyName ?? name.name).text === "createRequire") requireFactories.add(name.name.text);
          }
        }
      }
    }
    const isFactory = node => ts.isIdentifier(node) && requireFactories.has(node.text) ||
      ts.isPropertyAccessExpression(node) && node.name.text === "createRequire";
    const isCreatedRequire = node => ts.isCallExpression(node) && isFactory(node.expression);
    function isScope(node) {
      return ts.isSourceFile(node) || ts.isBlock(node) || ts.isFunctionLike(node);
    }
    function findRequireNames(node) {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer &&
        isCreatedRequire(node.initializer)) {
        let scope = node.parent;
        while (!isScope(scope)) scope = scope.parent;
        const names = requireNames.get(scope) ?? new Set();
        names.add(node.name.text);
        requireNames.set(scope, names);
      }
      ts.forEachChild(node, findRequireNames);
    }
    findRequireNames(source);
    function isRequire(node) {
      if (isCreatedRequire(node)) return true;
      if (!ts.isIdentifier(node)) return false;
      if (/^require(?:\$\d+)?$/.test(node.text)) return true;
      for (let parent = node.parent; parent; parent = parent.parent) {
        if (requireNames.get(parent)?.has(node.text)) return true;
      }
      return false;
    }
    if (/\/extractor\/format\/index\.js$/.test(path)) {
      for (const node of source.statements) {
        if (ts.isExportDeclaration(node) && !node.moduleSpecifier && node.exportClause && ts.isNamedExports(node.exportClause)) {
          for (const name of node.exportClause.elements) {
            if (name.name.text === "resolveCodec") codecResolvers.add((name.propertyName ?? name.name).text);
          }
        }
      }
    }
    const spec = (value, kind, caller) => {
      const request = literal(value);
      // Known extraction-only codec dispatch. The loader / registry call sites
      // are still hashed. Do not use the `experimental` object overload as a
      // preservation proof. In particular don't skip arbitrary lazy imports.
      let parent = caller;
      while (parent && !ts.isPropertyAssignment(parent) && !ts.isFunctionDeclaration(parent)) parent = parent.parent;
      const inCodecRegistry = parent && ts.isPropertyAssignment(parent) && parent.name.getText(source) === "codec";
      const inCodecResolver = parent && ts.isFunctionDeclaration(parent) && (codecResolvers.has(parent.name?.text) ||
        (parent.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.AsyncKeyword) &&
          (packageKind === "messages" && /^dist\/format-[\w-]+\.mjs$/.test(path) || path === entries.require) &&
          parent.getText(source).includes("Could not load codec") &&
          parent.getText(source).includes("Could not resolve the codec package")));
      const compact = value?.getText(source).replace(/\s/g, "");
      if (inCodecRegistry && (request === "@eloqnt/format-json" ||
        /^\.\/(?:codecs\/)?(?:BuiltInPoCodec|JSONCodec|POCodec)(?:-[\w-]+)?\.(?:js|cjs|mjs)$/.test(request ?? "")) ||
        inCodecResolver && (kind === "dynamic" && /^(?:\w+|(?:\w+(?:\.\w+)?|\(0,\w+\.pathToFileURL\))\(\w+\)\.href)$/.test(compact ?? "") ||
          kind === "resolve" && /^\w+\.codec$/.test(compact ?? ""))) {
        deferred.add(request ?? compact);
      } else if (request === undefined) {
        problems.add(`nonliteral ${kind} in ${path}`);
      } else if (request.startsWith(".")) {
        visit(posix.normalize(posix.join(posix.dirname(path), request)));
      } else if (!isBuiltin(request)) {
        const kinds = external.get(request) ?? new Set();
        kinds.add(kind);
        external.set(request, kinds);
      }
    };
    function walk(node) {
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
        if (node.moduleSpecifier) spec(node.moduleSpecifier, "static", node);
      } else if (ts.isCallExpression(node)) {
        const callee = node.expression;
        if (callee.kind === ts.SyntaxKind.ImportKeyword) spec(node.arguments[0], "dynamic", node);
        if (isRequire(callee)) {
          spec(node.arguments[0], "require", node);
        } else if (ts.isPropertyAccessExpression(callee) && isRequire(callee.expression) && callee.name.text === "resolve") {
          spec(node.arguments[0], "resolve", node);
        }
        if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) &&
            callee.expression.text === "Object" && callee.name.text === "assign" &&
            node.arguments.some(arg => ts.isIdentifier(arg) && arg.text === "nextIntlConfig")) {
          ownership.add(node.getText(source).replace(/\s/g, ""));
        }
      } else if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) &&
          node.expression.text === "nextIntlConfig") {
        if (ts.isBinaryExpression(node.parent) && node.parent.left === node &&
          node.parent.operatorToken.kind === ts.SyntaxKind.EqualsToken) writes.add(node.name.text);
        else problems.add(`unexpected read from config additions in ${path}`);
      } else if ((ts.isIdentifier(node) || ts.isStringLiteral(node)) && node.text === "pageExtensions") {
        problems.add(`explicit pageExtensions reference in ${path}`);
      } else if (ts.isIdentifier(node) && node.text === "nextIntlConfig") {
        const parent = node.parent;
        if (!(ts.isVariableDeclaration(parent) && parent.name === node &&
          parent.initializer && ts.isObjectLiteralExpression(parent.initializer) && parent.initializer.properties.length === 0) &&
          !(ts.isPropertyAccessExpression(parent) && parent.expression === node) &&
          !(ts.isCallExpression(parent) && parent.getText(source).replace(/\s/g, "") === "Object.assign({},nextConfig,nextIntlConfig)")) {
          problems.add(`unexpected use of config additions in ${path}`);
        }
      }
      ts.forEachChild(node, walk);
    }
    walk(source);
  }
  for (const path of entryPaths) visit(path);
  return {
    files: Object.fromEntries([...files].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)),
    external: Object.fromEntries([...external].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([id, kinds]) => [id, [...kinds].sort()])),
    ownership: [...ownership].sort(),
    writes: [...writes].sort(),
    deferred: [...deferred].sort(),
    problems: [...problems].sort(),
  };
}
