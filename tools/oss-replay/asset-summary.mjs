import { readFileSync } from 'node:fs'

const [sourceFile, manifestFile] = process.argv.slice(2)
const source = JSON.parse(readFileSync(sourceFile, 'utf8'))
const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'))
const used = new Map()
function key(id) {
  return id.replace(/\?.*$/, '').replace(/^\0/, '').replace(/^\/+/, '')
}
for (const chunk of manifest) {
  for (const module of chunk.modules) {
    if (module.bytes <= 0) continue
    const id = key(module.id)
    if (!used.has(id)) used.set(id, [])
    used.get(id).push({ file: chunk.file, bytes: module.bytes, imports: module.imports.map(key), exports: module.renderedExports })
  }
}
function describe(path) {
  const uses = used.get(path) ?? []
  return uses.map(({ file, bytes, exports }) => ({ file, bytes, exports }))
}
function deps(path, seen = new Set()) {
  if (seen.has(path)) return seen
  seen.add(path)
  for (const use of used.get(path) ?? []) {
    for (const dep of use.imports) if (used.has(dep)) deps(dep, seen)
  }
  return seen
}
const actions = source.actions.map(action => ({
  path: action.path,
  present: describe(action.path),
  serverDependencies: action.serverDependencies.flatMap(({ path, via, envNames }) => {
    const uses = describe(path)
    return uses.length ? [{ path, via, envNames, uses }] : []
  }),
  serverPackages: [...deps(action.path)].filter(id =>
    /(?:^|\/)(?:chokidar|readdirp|server-only|postgres|pg|drizzle-orm|@prisma|bcryptjs)(?:\/|@)/.test(id),
  ).map(path => ({ path, uses: describe(path) })),
}))
const otherCriticalModules = source.criticalSources.flatMap(({ path, via }) => {
  const uses = describe(path)
  return uses.length ? [{ path, via, uses }] : []
})
const serverRoutes = (source.serverRoutes ?? []).map(({ path }) => ({ path, uses: describe(path) }))
const largestCritical = [
  ...actions.flatMap(a => a.serverPackages), ...otherCriticalModules,
].flatMap(({ path, uses }) => uses.map(use => ({ path, ...use }))).sort((a, b) => b.bytes - a.bytes)[0] ?? null
console.log(JSON.stringify({ actions, otherCriticalModules, serverRoutes, largestCritical }, null, 2))
