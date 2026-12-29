#!/usr/bin/env node
// Compare emitted import/re-export declarations, not whole generated files.
// Usage: node compare-runtime-imports.mjs <before-app> <after-app>
import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'

const sourceExtension = /\.(?:[cm]?[jt]s|[jt]sx)$/i
const bootstrap = /^(?:router|server|vite\.config|routeTree\.gen)\.(?:[cm]?[jt]s|[jt]sx)$/i
const printer = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed })

/** Return ordered, comment-free declarations. Inline type specifiers are retained:
 * unlike `import type`, an inline-type-only import can still emit a module load. */
export function runtimeImports(filename, text) {
  const file = ts.createSourceFile(filename, text, ts.ScriptTarget.Latest, true)
  if (file.parseDiagnostics.length) throw new Error(`Could not parse runtime imports in ${filename}`)
  return file.statements.filter((node) => {
    if (ts.isImportDeclaration(node)) return !node.importClause?.isTypeOnly
    if (ts.isImportEqualsDeclaration(node)) return !node.isTypeOnly
    return ts.isExportDeclaration(node) && !node.isTypeOnly && !!node.moduleSpecifier
  }).map((node) => printer.printNode(ts.EmitHint.Unspecified, node, file))
}

async function filesIn(root) {
  // A missing app must not silently compare equal to another missing app.
  if (!(await stat(root)).isDirectory()) throw new Error(`Not a directory: ${root}`)
  const files = []
  async function walk(relative) {
    let entries
    try { entries = await readdir(path.join(root, relative), { withFileTypes: true }) }
    catch (error) { if (error.code === 'ENOENT') return; throw error }
    for (const entry of entries) {
      const child = path.join(relative, entry.name)
      if (entry.isDirectory()) await walk(child)
      else if (entry.isFile() && sourceExtension.test(entry.name)) files.push(child)
    }
  }
  await walk('src/routes')
  await walk('src/start')
  for (const directory of ['', 'src']) {
    let entries
    try { entries = await readdir(path.join(root, directory), { withFileTypes: true }) }
    catch (error) { if (error.code === 'ENOENT') continue; throw error }
    for (const entry of entries) {
      if (entry.isFile() && bootstrap.test(entry.name)) files.push(path.join(directory, entry.name))
    }
  }
  return files.sort()
}

/** Compare both file sets as well as each file's ordered runtime declarations. */
export async function compareTrees(before, after) {
  const [left, right] = await Promise.all([filesIn(before), filesIn(after)])
  const leftSet = new Set(left), rightSet = new Set(right)
  const paths = [...new Set([...left, ...right])].sort()
  if (!paths.length) throw new Error('No generated source files found')
  const differences = []
  for (const file of paths) {
    if (!leftSet.has(file) || !rightSet.has(file)) {
      differences.push({ file, missing: leftSet.has(file) ? 'after' : 'before' })
      continue
    }
    const [a, b] = await Promise.all([
      readFile(path.join(before, file), 'utf8'), readFile(path.join(after, file), 'utf8'),
    ])
    const leftImports = runtimeImports(file, a), rightImports = runtimeImports(file, b)
    if (JSON.stringify(leftImports) !== JSON.stringify(rightImports)) {
      differences.push({ file, before: leftImports, after: rightImports })
    }
  }
  return { checked: paths.length, differences }
}

async function main() {
  const [before, after, ...extra] = process.argv.slice(2)
  if (!before || !after || extra.length) {
    console.error('Usage: compare-runtime-imports.mjs <before-app> <after-app>')
    process.exitCode = 2
    return
  }
  try {
    const result = await compareTrees(before, after)
    console.log(JSON.stringify(result, null, 2))
    if (result.differences.length) process.exitCode = 1
  } catch (error) {
    console.error(JSON.stringify({ error: error.message }))
    process.exitCode = 2
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await main()
