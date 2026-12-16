// Output marker names and asset paths only, never any matching secret values.
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const [app, path] = process.argv.slice(2)
const root = resolve(path)
const markers = {
  peanut: {
    'watcher: settings file changed': 'Settings file changed, resetting cache',
    'settings file default path': './config/settings.yml',
    'auth storage default path': 'config/auth.yaml',
    'NUT update from action': 'Failed to save variable',
    'settings env name': 'SETTINGS_FILE',
    'auth env name': 'AUTH_FILE_PATH',
    'chokidar/readdirp runtime process.platform': 'process.platform===`win32`',
    'credentials auth DB file error': 'Auth settings saved successfully',
  },
  spliit: {
    'Prisma connection env name': 'POSTGRES_PRISMA_URL',
    'Prisma datasource env name': 'POSTGRES_URL_NON_POOLING',
    'server DB toggle env name': 'PERF_INSTRUMENTATION_ENABLED',
    'title action server guard': 'Category extraction is not enabled.',
    'receipt action server guard': 'Receipt extraction is not enabled.',
    'OpenAI credential env name': 'OPENAI_API_KEY',
    'server Prisma adapter': 'PrismaPgAdapter',
  },
  morphic: {
    'database connection env name': 'DATABASE_RESTRICTED_URL',
    'database guard error': 'DATABASE_URL or DATABASE_RESTRICTED_URL environment variable is not set',
    'SQL RLS setting': 'app.current_user_id',
    'Better Auth table field': 'impersonated_by',
    'Better Auth ban field': 'ban_reason',
    'server DB operation': 'DB - upsertMessage called',
    'Better Auth credential env name': 'BETTER_AUTH_SECRET',
    'site feedback action catch': 'Failed to save feedback:',
    'site feedback external service env name': 'SLACK_WEBHOOK_URL',
    'server PostgreSQL setting': 'DATABASE_SSL_DISABLED',
  },
}[app]
if (!markers) throw new Error('unknown app')
const exactValues = Object.entries(process.env).flatMap(([key, value]) =>
  key.startsWith('BATTLE_ASSET_VALUE_') && value?.length >= 12
    ? [[`value of ${key.slice('BATTLE_ASSET_VALUE_'.length)}`, value]] : [])
const hits = Object.fromEntries([...Object.keys(markers), ...exactValues.map(([key]) => key)].map(key => [key, []]))
let files = 0
function visit(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name)
    if (entry.isDirectory()) visit(file)
    if (!entry.isFile() || !/\.(?:m?js|css|html|map|json)$/.test(entry.name)) continue
    files++
    const text = readFileSync(file, 'utf8')
    for (const [name, value] of [...Object.entries(markers), ...exactValues]) {
      if (text.includes(value)) hits[name].push(relative(root, file))
    }
  }
}
visit(root)
console.log(JSON.stringify({ app, files, hits }, null, 2))
