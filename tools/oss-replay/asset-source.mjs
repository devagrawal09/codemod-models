// Inventory module directives/imports from the pinned source (excluding TS types).
import ts from 'typescript'
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { join, dirname, relative, resolve } from 'node:path'

const root = resolve(process.argv[2])
const inputs = new Map()
const aliasRoots = [join(root, 'src'), root]
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || ['node_modules', 'generated', 'public', '__tests__'].includes(entry.name)) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) walk(path)
    if (!entry.isFile() || !/\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name) || /\.(test|spec|d)\.[jt]sx?$/.test(entry.name)) continue
    const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true)
    const statements = source.statements
    const directive = ts.isExpressionStatement(statements[0] ?? {}) ? statements[0].expression?.text : undefined
    const action = directive === 'use server'
    const imports = new Set()
    function read(node) {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && ts.isStringLiteral(node.moduleSpecifier ?? {}) && !node.isTypeOnly) {
        const clause = node.importClause
        if (!clause?.isTypeOnly && (!clause?.namedBindings?.elements || clause.name || clause.namedBindings.elements.some(e => !e.isTypeOnly))) imports.add(node.moduleSpecifier.text)
      }
      if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText() === 'require') && ts.isStringLiteral(node.arguments[0] ?? {})) imports.add(node.arguments[0].text)
      ts.forEachChild(node, read)
    }
    ts.forEachChild(source, read)
    const other = action ? statements.slice(1).filter(node =>
      !ts.isImportDeclaration(node) && !ts.isInterfaceDeclaration(node) && !ts.isTypeAliasDeclaration(node) &&
      !(ts.isFunctionDeclaration(node) && node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) &&
      !(ts.isExportDeclaration(node) && node.isTypeOnly),
    ).map(node => ({ line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1, kind: ts.SyntaxKind[node.kind] })) : []
    const critical = [...imports].filter(name => isBuiltin(name) || name === 'server-only' ||
      /^(?:@prisma\/|drizzle-orm|postgres$|pg$|chokidar$)/.test(name))
    const envNames = [
      ...new Set([...source.text.matchAll(/\bprocess\.env(?:\.([A-Z][A-Z0-9_]+)|\[['"]([A-Z][A-Z0-9_]+)['"]\])/g)]
        .map(([, key, bracket]) => key ?? bracket)
        .filter(key => key !== 'NODE_ENV' && !key.startsWith('NEXT_PUBLIC_'))),
    ]
    inputs.set(path, { action, directive, imports: [...imports], other, critical, envNames })
  }
}
walk(root)
function find(spec, src) {
  const bases = spec.startsWith('.') ? [resolve(dirname(src), spec)] :
    spec.startsWith('@/') ? aliasRoots.map(p => join(p, spec.slice(2))) : []
  for (const base of bases) {
    for (const suffix of ['', '.ts', '.tsx', '.js', '.mjs', '/index.ts', '/index.tsx', '/index.js']) {
      const path = base.replace(/\.[cm]?js$/, '') + suffix
      if (inputs.has(path) || existsSync(path) && inputs.has(base)) return inputs.has(path) ? path : base
    }
  }
}
function reach(start, seen = new Set()) {
  if (seen.has(start)) return seen
  seen.add(start)
  for (const spec of inputs.get(start)?.imports ?? []) {
    const dep = find(spec, start)
    if (dep) reach(dep, seen)
  }
  return seen
}
const actions = [...inputs.entries()].filter(([, node]) => node.action).map(([file, node]) => ({
  path: relative(root, file), other: node.other, imports: node.imports,
  serverDependencies: [...reach(file)].flatMap(path => {
    const which = inputs.get(path).critical
    const envNames = inputs.get(path).envNames
    return which.length || envNames.length ? [{ path: relative(root, path), via: which, envNames }] : []
  }),
}))
const criticalSources = [...inputs.entries()].flatMap(([file, node]) =>
  node.critical.length ? [{ path: relative(root, file), via: node.critical }] : [])
const serverRoutes = [...inputs].flatMap(([file, node]) =>
  /(?:^|\/)app\/.*(?:page|layout)\.[jt]sx?$/.test(relative(root, file)) && node.directive !== 'use client'
    ? [{ path: relative(root, file) }] : [])
console.log(JSON.stringify({ actions, criticalSources, serverRoutes }, null, 2))
