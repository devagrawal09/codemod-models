// Instrument the real production build without changing the migrated app or
// emitting sourcemaps (which would expose the whole original source).
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { writeFileSync } from 'node:fs'

const output = resolve(process.argv[2])
const requireApp = createRequire(resolve('package.json'))
const viteDir = dirname(requireApp.resolve('vite/package.json'))
const { createBuilder } = await import(pathToFileURL(resolve(viteDir, 'dist/node/index.js')))
const client = []
const builder = await createBuilder({
  plugins: [{
    name: 'battle-public-module-inventory',
    generateBundle(_, bundle) {
      if (this.environment.name !== 'client') return
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue
        const modules = Object.entries(chunk.modules).map(([id, data]) => {
          const info = this.getModuleInfo(id)
          return {
            id: id.replaceAll(`${process.cwd()}/`, ''),
            bytes: data.renderedLength,
            renderedExports: data.renderedExports,
            removedExports: data.removedExports,
            imports: [...(info?.importedIds ?? []), ...(info?.dynamicallyImportedIds ?? [])].map(
              path => path.replaceAll(`${process.cwd()}/`, ''),
            ),
          }
        })
        client.push({ file: chunk.fileName, modules })
      }
    },
  }],
})
await builder.buildApp()
if (!client.length) throw new Error('Client build did not emit its module graph')
writeFileSync(output, JSON.stringify(client, null, 2))
