import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createWriteStream, readFileSync, readdirSync, statfsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, appendFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { join, resolve, dirname } from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { flows, testPassword } from './write-flows.mjs'

const [app, side, source, deployment, evidence] = process.argv.slice(2)
if (!flows[app] || !['next', 'checkout', 'isolated'].includes(side) || !source || !deployment || !evidence) {
  throw new Error('usage: write-paths.mjs <peanut|spliit|morphic> <next|checkout|isolated> <pinned source> <server cwd> <evidence>')
}
const dir = resolve(deployment)
const out = resolve(evidence)
mkdirSync(out, { recursive: true })
const requireTool = createRequire(resolve(process.env.BATTLE_WRITE_TOOLS || '_battle/write-tools', 'package.json'))
const { chromium } = requireTool('playwright')
const { default: EmbeddedPostgres } = await import(pathToFileURL(requireTool.resolve('embedded-postgres')))
const { Client } = requireTool('pg')
const scratch = mkdtempSync(join(dirname(out), '.write-'))
const owned = new Set()
let db, pg, browser
function disk() {
  const { bavail, bsize } = statfsSync('/')
  if (bavail * bsize < 22 * 1024 ** 3) throw new Error('disk below 22 GiB')
}
function start(bin, args, cwd, env, log) {
  disk()
  const file = createWriteStream(join(out, log))
  const child = spawn(bin, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
  child.stdout.pipe(file, { end: false })
  child.stderr.pipe(file, { end: false })
  const stopped = new Promise(resolve => {
    child.once('error', error => { file.write(`${error}\n`) })
    child.once('close', () => { file.end(); resolve() })
  })
  const proc = { child, stopped }
  owned.add(proc)
  return proc
}
async function stop({ child, stopped }) {
  if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM')
  const kill = setTimeout(() => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
  }, 2000)
  kill.unref()
  await stopped
  clearTimeout(kill)
}
function port() {
  return new Promise((resolve, reject) => {
    const socket = createServer().once('error', reject)
    socket.listen(0, '127.0.0.1', () => {
      const { port } = socket.address()
      socket.close(error => error ? reject(error) : resolve(port))
    })
  })
}
async function ready(origin, { child }) {
  const route = app === 'peanut' ? '/api/auth/session' : '/favicon.ico'
  for (let i = 0; i < 30; i++) {
    if (child.exitCode !== null || child.signalCode !== null) break
    try {
      const response = await fetch(`${origin}${route}`, { redirect: 'manual', signal: AbortSignal.timeout(1200) })
      await response.body?.cancel()
      return
    } catch {}
    await delay(250)
  }
  throw new Error(`${side} did not start; see server.log`)
}
async function database() {
  const dbPort = await port()
  const password = randomBytes(18).toString('hex')
  pg = new EmbeddedPostgres({
    databaseDir: join(scratch, 'db'), user: 'battle', password, port: dbPort,
    initdbFlags: ['--locale=C', '--encoding=UTF8'], onLog() {},
  })
  await pg.initialise()
  appendFileSync(join(scratch, 'db', 'postgresql.conf'), "\nlisten_addresses = '127.0.0.1'\n")
  await pg.start()
  await pg.createDatabase('battle')
  const url = `postgresql://battle:${password}@127.0.0.1:${dbPort}/battle`
  db = new Client({ connectionString: url })
  await db.connect()
  if (app === 'spliit') {
    const root = resolve(source, 'prisma/migrations')
    for (const entry of readdirSync(root, { withFileTypes: true }).filter(e => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
      await db.query(readFileSync(join(root, entry.name, 'migration.sql'), 'utf8'))
    }
  } else {
    const root = resolve(source, 'drizzle')
    for (const file of readdirSync(root).filter(name => name.endsWith('.sql')).sort()) {
      const sql = readFileSync(join(root, file), 'utf8')
      for (const stmt of sql.split('--> statement-breakpoint')) await db.query(stmt)
    }
  }
  return url
}
function loopback(url) {
  return url.protocol === 'http:' && url.hostname === '127.0.0.1'
}
const next = side === 'next'
try {
  disk()
  const dbUrl = app === 'peanut' ? undefined : await database()
  async function server(flow, state) {
    const serverPort = await port()
    const origin = `http://127.0.0.1:${serverPort}`
    const env = {
    // Don't inherit provider keys, cookies, or the developer's app settings.
    PATH: process.env.PATH, HOME: scratch, TMPDIR: scratch,
    HOSTNAME: '127.0.0.1', HOST: '127.0.0.1', NITRO_HOST: '127.0.0.1',
    PORT: String(serverPort), NITRO_PORT: String(serverPort), NEXT_TELEMETRY_DISABLED: '1',
    NODE_ENV: 'production', NO_PROXY: '127.0.0.1', FAVICON_PROVIDER_URL: 'off',
    ...(app === 'spliit' && { POSTGRES_PRISMA_URL: dbUrl, POSTGRES_URL_NON_POOLING: dbUrl, BASE_URL: origin }),
      ...(app === 'morphic' && {
        DATABASE_URL: dbUrl, DATABASE_SSL_DISABLED: 'true', AUTH_PROVIDER: 'better-auth', BETTER_AUTH_URL: origin, ENABLE_SHARE: 'true',
        BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
      }),
      ...(app === 'peanut' && {
        AUTH_SECRET: randomBytes(32).toString('hex'), AUTH_TRUST_HOST: 'true', AUTH_URL: origin,
        SETTINGS_FILE: join(state, 'settings.yml'), AUTH_FILE_PATH: join(state, 'auth.yaml'),
        ...(flow?.id.startsWith('settings') && { AUTH_DISABLED: 'true', DISABLE_VERSION_CHECK: 'true' }),
      }),
    }
    if (app === 'peanut' && ['login', 'credentials-api'].includes(flow?.id)) {
      const hash = requireTool('bcryptjs').hashSync(testPassword, 10)
      writeFileSync(env.AUTH_FILE_PATH, `username: battle\npasswordHash: ${hash}\n`, { mode: 0o600 })
    }
    const proc = start(process.execPath, next
      ? ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(serverPort)]
      : [side === 'isolated' ? 'server/index.mjs' : '.output/server/index.mjs'], dir, env,
    flow ? `server-${flow.id}-${state.endsWith('true') ? 'js' : 'no-js'}.log` : 'server.log')
    await ready(origin, proc)
    return { origin, proc }
  }
  const shared = app === 'peanut' ? undefined : await server()
  browser = await chromium.launch()
  for (const javaScriptEnabled of [true, false]) {
    for (const flow of flows[app]) {
      if (process.env.BATTLE_WRITE_FLOWS && !process.env.BATTLE_WRITE_FLOWS.split(',').includes(flow.id)) continue
      const row = { app, flow: flow.id, side, js: javaScriptEnabled, result: 'not run' }
      const reason = flow.skip || (!javaScriptEnabled && !flow.form && 'not a form (requires browser JavaScript)')
      if (reason) { console.log(JSON.stringify({ ...row, reason })); continue }
      disk()
      const state = join(scratch, `${flow.id}-${javaScriptEnabled}`)
      mkdirSync(state)
      const { origin, proc } = shared ?? await server(flow, state)
      const context = await browser.newContext({
        javaScriptEnabled, serviceWorkers: 'block',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      })
      const network = [], errors = [], blocked = []
      await context.route('**/*', route => {
        const url = new URL(route.request().url())
        if (loopback(url) && url.origin === origin) return route.continue()
        blocked.push(url.hostname)
        return route.abort()
      })
      await context.routeWebSocket('**/*', socket => {
        if (new URL(socket.url()).origin === origin.replace('http:', 'ws:')) socket.connectToServer()
        else socket.close()
      })
      const page = await context.newPage()
      page.setDefaultTimeout(5000)
      page.setDefaultNavigationTimeout(8000)
      const hydration = []
      let current
      function pageRow(url) {
        const dest = new URL(url)
        if (dest.origin !== origin) return
        if (!current || current.url !== dest.pathname) {
          current = { url: dest.pathname, uncaught: [], console: [], boundaries: [] }
          hydration.push(current)
        }
        return current
      }
      page.on('framenavigated', frame => { if (frame === page.mainFrame()) pageRow(frame.url()) })
      page.on('pageerror', e => {
        errors.push(e.message)
        pageRow(page.url())?.uncaught.push(e.message)
      })
      page.on('console', message => {
        if (message.type() !== 'error') return
        errors.push(message.text())
        pageRow(page.url())?.console.push(message.text())
      })
      if (javaScriptEnabled) {
        await page.exposeBinding('__battleBoundary', ({ frame }, url, signature) => {
          if (frame !== page.mainFrame()) return
          const visited = pageRow(url)
          if (visited && !visited.boundaries.includes(signature)) visited.boundaries.push(signature)
        })
        await page.addInitScript(() => {
          let last
          new MutationObserver(() => {
            const found = [...document.querySelectorAll('strong, h1, h2, [role=alert]')]
              .map(node => node.textContent?.trim())
              .find(text => /^(Something went wrong[!.]?|Application error:.*|Internal Server Error|An error occurred[!.]?)$/i.test(text ?? ''))
            if (found && found !== last) void window.__battleBoundary(location.href, found)
            last = found
          }).observe(document, { childList: true, subtree: true, characterData: true })
        })
      }
      const watched = new WeakMap()
      page.on('request', r => {
        if (r.method() === 'GET' && !r.isNavigationRequest() && !new URL(r.url()).pathname.includes('/api/')) return
        if (new URL(r.url()).origin !== origin) return
        const headers = r.headers()
        const pageHint = headers['x-next-to-start-page']
        const entry = {
          method: r.method(), path: new URL(r.url()).pathname,
          kind: r.isNavigationRequest() ? 'document' : r.resourceType(),
          form: headers['content-type'], action: Object.hasOwn(headers, 'next-action'),
          ...(pageHint && { pageHint: pageHint.split(/[?#]/, 1)[0] }),
        }
        watched.set(r, entry)
        network.push(entry)
      })
      page.on('response', async r => {
        const entry = watched.get(r.request())
        if (!entry) return
        entry.status = r.status()
        if (entry.method !== 'GET' && !r.request().isNavigationRequest() && !entry.path.startsWith('/api/auth/')) {
          const type = r.headers()['content-type'] ?? ''
          if (/json|rsc|text\/plain/.test(type)) {
            try { entry.response = (await r.text()).slice(0, 2000) } catch {}
          }
        }
      })
      page.on('requestfailed', r => {
        const entry = watched.get(r)
        if (entry) entry.failed = r.failure()?.errorText
      })
      try {
        const persisted = await flow.run({ page, db, origin, js: javaScriptEnabled, state, side })
        Object.assign(row, { result: 'works', persisted })
      } catch (err) {
        Object.assign(row, { result: 'fails', reason: String(err).slice(0, 2000) })
      }
      await delay(300)
      Object.assign(row, {
        url: new URL(page.url()).pathname, visible: await page.locator('body').innerText({ timeout: 1000 }).then(t => t.slice(0, 1200), () => ''),
        network, errors, hydration, blocked: [...new Set(blocked)],
      })
      if (app === 'peanut' && !javaScriptEnabled && flow.id === 'login') {
        row.loginVisibility = await page.locator('input[name=username]').evaluateAll(inputs =>
          inputs.map(input => ({
            visible: input.getClientRects().length > 0,
            hiddenAncestor: input.closest('[hidden]')?.id ?? null,
          })),
        )
      }
      await context.close()
      if (!shared) await stop(proc)
      console.log(JSON.stringify(row, (_, value) => {
        if (typeof value !== 'string') return value
        const clean = value.replaceAll(testPassword, '<test password>')
        return dbUrl ? clean.replaceAll(dbUrl, '<local DB>').replaceAll(new URL(dbUrl).password, '<local password>') : clean
      }))
    }
  }
} finally {
  await browser?.close()
  await Promise.all([...owned].map(stop))
  await db?.end()
  await pg?.stop()
  rmSync(scratch, { recursive: true, force: true })
}
