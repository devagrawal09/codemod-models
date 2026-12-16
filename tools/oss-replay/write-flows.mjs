import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { randomBytes, randomUUID } from 'node:crypto'

export const testPassword = randomBytes(12).toString('hex')
const token = () => `Battle ${randomBytes(5).toString('hex')}`
const reason = (id, skip) => ({ id, skip })
const form = (id, run) => ({ id, run, form: true })
const button = (page, name) => page.getByRole('button', { name, exact: true })
const read = file => { try { return readFileSync(file, 'utf8') } catch (e) { if (e.code !== 'ENOENT') throw e; return '' } }
const go = (page, path) => page.goto(path, { waitUntil: 'domcontentloaded' })
async function until(description, fn, ms = 5000) {
  const end = Date.now() + ms
  do {
    const result = await fn()
    if (result) return result
    await delay(125)
  } while (Date.now() < end)
  throw new Error(description)
}
const one = async (db, sql, ...params) => (await db.query(sql, params)).rows[0]
async function seedGroup(db) {
  // Fixture only: each mutation is exercised independently even if Create fails.
  const id = randomUUID()
  await db.query('INSERT INTO "Group" (id,name,currency,"currencyCode") VALUES ($1,$2,$3,$4)', [id, token(), '$', 'USD'])
  for (const name of ['John', 'Jane']) await db.query('INSERT INTO "Participant" (id,name,"groupId") VALUES ($1,$2,$3)', [randomUUID(), name, id])
  return id
}
async function seedExpense(db, groupId) {
  const id = randomUUID()
  const p = await one(db, 'SELECT id FROM "Participant" WHERE "groupId"=$1 AND name=$2', groupId, 'John')
  await db.query('INSERT INTO "Expense" (id,title,amount,"groupId","paidById","categoryId") VALUES ($1,$2,1234,$3,$4,0)', [id, token(), groupId, p.id])
  await db.query('INSERT INTO "ExpensePaidFor" ("expenseId","participantId",shares) SELECT $1,id,100 FROM "Participant" WHERE "groupId"=$2', [id, groupId])
  return id
}
async function loginFields(page) {
  await page.locator('[name=username]').fill('battle')
  await page.locator('[name=password]').fill(testPassword)
}
async function hydratedForm(page, js) {
  if (js) await page.waitForFunction(() =>
    [...document.querySelectorAll('form')].some(form =>
      form.getClientRects().length > 0 && Object.keys(form).some(key => key.startsWith('__reactProps$'))),
  )
}
async function morphicSignUp(page, db, origin, js = true) {
  const email = `${randomUUID()}@example.invalid`
  await go(page, `${origin}/auth/sign-up`)
  await hydratedForm(page, js)
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.locator('form #password:visible').fill(testPassword)
  await page.locator('form #repeat-password:visible').fill(testPassword)
  await button(page, 'Sign Up').click()
  const user = await until('Account not in PostgreSQL', () => one(db, 'SELECT id FROM "user" WHERE email=$1', email))
  await page.waitForURL(url => url.pathname === '/', { timeout: 6000 })
  return { email, userId: user.id }
}
async function morphicChat(db, userId) {
  const id = randomUUID(), title = token()
  await db.query('INSERT INTO chats (id,title,user_id,visibility) VALUES ($1,$2,$3,$4)', [id, title, userId, 'private'])
  for (const role of ['user', 'assistant']) {
    const message = randomUUID()
    await db.query('INSERT INTO messages (id,chat_id,role) VALUES ($1,$2,$3)', [message, id, role])
    await db.query('INSERT INTO parts (id,message_id,"order",type,text_text) VALUES ($1,$2,0,$3,$4)', [randomUUID(), message, 'text', `Seeded ${role} message`])
  }
  return { id, title }
}
export const flows = {
  peanut: [
    form('setup', async ({ page, origin, state, js }) => {
      await go(page, `${origin}/setup`)
      await hydratedForm(page, js)
      await loginFields(page)
      await page.locator('form button[type=submit]').click()
      await until('No new user in auth.yaml', () => /^username: battle$/m.test(read(join(state, 'auth.yaml'))))
      await page.waitForURL(url => url.pathname === '/login', { timeout: 6000 })
      return 'auth.yaml has new user; redirected to login'
    }),
    form('login', async ({ page, origin, js }) => {
      await go(page, `${origin}/login?callbackUrl=/settings`)
      await hydratedForm(page, js)
      await loginFields(page)
      const submittedRedirect = await page.locator('form input[name=redirectTo]').inputValue()
      await page.getByTestId('login-button').click()
      await until('No NextAuth session cookie', async () =>
        (await page.context().cookies()).some(c => /authjs\.session-token$/.test(c.name)))
      const session = await page.request.get(`${origin}/api/auth/session`, { maxRedirects: 0 })
      assert.equal((await session.json()).user?.name, 'battle')
      await page.waitForURL(url => url.pathname !== '/login', { timeout: 6000 }).catch(error => {
        if (error.name !== 'TimeoutError') throw error
      })
      const landed = new URL(page.url()).pathname
      return `auth session cookie verified by GET /api/auth/session; submitted redirectTo=${submittedRedirect}, landed on ${landed} (expected /settings)`
    }),
    {
      id: 'credentials-api',
      async run({ page, origin }) {
        await go(page, `${origin}/login`)
        const result = await page.evaluate(async password => {
          const csrf = await fetch('/api/auth/csrf')
          const { csrfToken } = await csrf.json()
          const r = await fetch('/api/auth/callback/credentials', {
            method: 'POST', headers: { 'X-Auth-Return-Redirect': '1' },
            body: new URLSearchParams({ csrfToken, username: 'battle', password, callbackUrl: `${location.origin}/settings` }),
          })
          const session = await fetch('/api/auth/session')
          return { status: r.status, who: (await session.json())?.user?.name }
        }, testPassword)
        assert.deepEqual(result, { status: 200, who: 'battle' })
        return 'NextAuth credentials route set session; GET /api/auth/session confirms it (HTTP control)'
      },
    },
    {
      id: 'settings-general',
      async run({ page, origin, state }) {
        await go(page, `${origin}/settings`)
        await page.getByRole('tab', { name: /general/i }).click()
        const panel = page.getByRole('tabpanel')
        await panel.getByRole('combobox').first().click()
        await page.getByRole('option', { name: 'DD/MM/YYYY', exact: true }).click()
        await button(panel, /apply/i).click()
        await until('DATE_FORMAT not persisted in settings.yml', () =>
          /^DATE_FORMAT: DD\/MM\/YYYY$/m.test(read(join(state, 'settings.yml'))))
        await page.getByText('Changes saved', { exact: true }).first().waitFor()
        await page.reload()
        await page.getByRole('tab', { name: /general/i }).click()
        const picker = await panel.getByRole('combobox').first().textContent()
        assert.match(read(join(state, 'settings.yml')), /^DATE_FORMAT: DD\/MM\/YYYY$/m)
        return `settings.yml still has DD/MM/YYYY after reload; picker displays ${picker?.trim()}`
      },
    },
    reason('device-command/set-variable/terminal', 'Requires a writable NUT server and safe test UPS; none configured'),
    reason('Influx connection', 'Requires real InfluxDB; none configured'),
  ],
  spliit: [
    {
      id: 'set-locale',
      async run({ page, origin }) {
        await go(page, `${origin}/groups`)
        await page.getByRole('button', { name: /English/i }).click()
        await page.getByRole('menuitem', { name: 'Français', exact: true }).click()
        await until('NEXT_LOCALE cookie did not change', async () =>
          (await page.context().cookies()).some(c => c.name === 'NEXT_LOCALE' && c.value === 'fr-FR'))
        await go(page, `${origin}/groups`)
        await page.getByRole('button', { name: 'Français', exact: true }).waitFor()
        return 'NEXT_LOCALE cookie and follow-up GET locale are French'
      },
    },
    form('create-group', async ({ page, db, origin, js }) => {
      const name = token()
      await go(page, `${origin}/groups/create`)
      if (js) await until('Currency field did not initialize', () => page.locator('input[name=currency]').inputValue())
      await page.getByRole('textbox', { name: 'Group name' }).fill(name)
      await button(page, 'Create').click()
      const row = await until('Group not in PostgreSQL', () => one(db, 'SELECT id FROM "Group" WHERE name=$1', name))
      await page.waitForURL(url => url.pathname.startsWith(`/groups/${row.id}/expenses`), { timeout: 6000 })
      const count = await one(db, 'SELECT count(*) FROM "Participant" WHERE "groupId"=$1', row.id)
      assert.equal(Number(count.count), 3)
      return 'Group and three participants in PostgreSQL; navigated to expenses'
    }),
    form('add-participant', async ({ page, db, origin, js }) => {
      const id = await seedGroup(db)
      const name = token()
      await go(page, `${origin}/groups/${id}/edit`)
      await button(page, 'Add participant').click()
      const input = page.locator('input[name="participants.2.name"]')
      if (!js && !await input.count()) throw new Error('Add participant did not render another input without JavaScript')
      await input.fill(name)
      await button(page, 'Save').click()
      await until('Participant not in PostgreSQL', () => one(db, 'SELECT id FROM "Participant" WHERE "groupId"=$1 AND name=$2', id, name))
      await go(page, `${origin}/groups/${id}/edit`)
      assert.equal(await input.inputValue(), name)
      return 'New participant in PostgreSQL and on follow-up GET'
    }),
    form('create-expense', async ({ page, db, origin, js }) => {
      const id = await seedGroup(db)
      const title = token()
      await go(page, `${origin}/groups/${id}/expenses/create`)
      await page.getByLabel('Expense title').fill(title)
      await page.getByLabel('Amount', { exact: true }).fill('12.34')
      await page.getByTestId('paid-by').click()
      if (!js && !await page.getByRole('option', { name: 'John' }).count()) throw new Error('Paid-by combobox does not open without JavaScript')
      await page.getByRole('option', { name: 'John', exact: true }).click()
      await button(page, 'Create').click()
      const row = await until('Expense not in PostgreSQL', () => one(db, 'SELECT id,amount FROM "Expense" WHERE "groupId"=$1 AND title=$2', id, title))
      assert.equal(row.amount, 1234)
      const shares = await one(db, 'SELECT count(*) FROM "ExpensePaidFor" WHERE "expenseId"=$1', row.id)
      assert.equal(Number(shares.count), 2)
      await page.waitForURL(url => url.pathname === `/groups/${id}/expenses`, { timeout: 6000 })
      return 'Expense, amount 1234 minor units and two shares in PostgreSQL'
    }),
    form('edit-expense', async ({ page, db, origin }) => {
      const group = await seedGroup(db)
      const id = await seedExpense(db, group)
      const title = token()
      await go(page, `${origin}/groups/${group}/expenses/${id}/edit`)
      await page.getByLabel('Expense title').fill(title)
      await button(page, 'Save').click()
      await until('Updated title not in PostgreSQL', () => one(db, 'SELECT id FROM "Expense" WHERE id=$1 AND title=$2', id, title))
      await go(page, `${origin}/groups/${group}/expenses/${id}/edit`)
      assert.equal(await page.getByLabel('Expense title').inputValue(), title)
      return 'Changed title in PostgreSQL and on follow-up GET'
    }),
    form('delete-expense', async ({ page, db, origin, js }) => {
      const group = await seedGroup(db)
      const id = await seedExpense(db, group)
      await go(page, `${origin}/groups/${group}/expenses/${id}/edit`)
      await button(page, 'Delete').click()
      if (!js && !await button(page, 'Yes').count()) throw new Error('Delete confirmation does not open without JavaScript')
      await button(page, 'Yes').click()
      await until('Deleted expense still in PostgreSQL', async () => !(await one(db, 'SELECT id FROM "Expense" WHERE id=$1', id)))
      await page.waitForURL(url => url.pathname === `/groups/${group}/expenses`, { timeout: 6000 })
      return 'Expense absent in PostgreSQL and returned to expenses'
    }),
    reason('receipt-upload', 'Requires an S3-compatible object store; AI extraction also requires a provider'),
  ],
  morphic: [
    {
      id: 'settings-theme',
      async run({ page, origin }) {
        await go(page, origin)
        await button(page, 'Open menu').click()
        await page.getByRole('menuitem', { name: 'Theme', exact: true }).hover()
        await page.getByRole('menuitem', { name: 'Dark', exact: true }).click()
        await page.reload()
        assert.equal(await page.evaluate(() => localStorage.getItem('theme')), 'dark')
        return 'Theme persisted across reload in browser storage (no server write)'
      },
    },
    {
      id: 'site-feedback',
      async run({ page, db, origin }) {
        const message = token()
        await go(page, origin)
        await button(page, 'Feedback').click()
        const dialog = page.getByRole('dialog')
        await dialog.getByRole('button').first().click()
        await dialog.getByPlaceholder('Your feedback', { exact: true }).fill(message)
        await button(dialog, 'Submit').click()
        await until('Feedback not in PostgreSQL', () => one(db, 'SELECT id FROM feedback WHERE message=$1', message))
        await dialog.waitFor({ state: 'hidden' })
        return 'Feedback stored in PostgreSQL; dialog closed'
      },
    },
    form('sign-up', async ({ page, db, origin, js }) => {
      await morphicSignUp(page, db, origin, js)
      return 'Better Auth account in PostgreSQL; navigated home'
    }),
    form('sign-in', async ({ page, db, origin, js }) => {
      let account
      if (js) account = await morphicSignUp(page, db, origin)
      else {
        // Re-use a successful earlier fixture account if present; native
        // submit behavior can still be observed when there isn't one.
        const row = await one(db, 'SELECT id, email FROM "user" ORDER BY created_at LIMIT 1')
        account = row ? { email: row.email, userId: row.id } : { email: 'battle@example.invalid' }
      }
      await page.context().clearCookies()
      await go(page, `${origin}/auth/login`)
      await hydratedForm(page, js)
      await page.getByLabel('Email', { exact: true }).fill(account.email)
      await page.locator('form #password:visible').fill(testPassword)
      await button(page, 'Sign In').click()
      await page.waitForURL(url => url.pathname === '/', { timeout: 6000 })
      const cookies = await page.context().cookies()
      assert.ok(cookies.some(c => /better-auth\.session_token$/.test(c.name)), 'no Better Auth session cookie')
      assert.ok(await one(db, 'SELECT id FROM session WHERE user_id=$1', account.userId))
      return 'Better Auth session cookie and PostgreSQL session; navigated home'
    }),
    {
      id: 'delete-history-chat',
      async run({ page, db, origin }) {
        const { userId } = await morphicSignUp(page, db, origin)
        const { id, title } = await morphicChat(db, userId)
        await go(page, `${origin}/search/${id}`)
        const link = page.getByRole('link').filter({ hasText: title })
        await link.waitFor()
        await page.keyboard.press('Meta+b')
        await link.locator('..').getByRole('button', { name: 'Chat Actions' }).click()
        await page.getByRole('menuitem', { name: 'Delete Chat', exact: true }).click()
        await button(page.getByRole('alertdialog'), 'Delete').click()
        await until('Deleted history chat still in PostgreSQL', async () => !(await one(db, 'SELECT id FROM chats WHERE id=$1', id)))
        assert.equal((await page.request.get(`${origin}/api/chats/${id}`, { maxRedirects: 0 })).status(), 404)
        return 'Owned history chat deleted in PostgreSQL; follow-up chat GET 404'
      },
    },
    {
      id: 'share-history-chat',
      async run({ page, db, origin }) {
        const { userId } = await morphicSignUp(page, db, origin)
        const { id } = await morphicChat(db, userId)
        await go(page, `${origin}/search/${id}`)
        await page.locator('button:has(svg.tabler-icon-share)').first().click()
        await button(page.getByRole('dialog'), 'Get link').click()
        await until('Chat was not made public in PostgreSQL', async () =>
          (await one(db, 'SELECT visibility FROM chats WHERE id=$1', id))?.visibility === 'public')
        await page.context().clearCookies()
        const r = await page.request.get(`${origin}/api/chats/${id}`, { maxRedirects: 0 })
        assert.equal(r.status(), 200)
        assert.equal((await r.json()).visibility, 'public')
        return 'Chat public in PostgreSQL and accessible via unauthenticated GET'
      },
    },
    reason('chat-send / regenerate', 'No model provider enabled'),
    reason('upload', 'No R2/S3-compatible object store configured'),
    reason('advanced-search', 'No SearXNG service configured'),
    reason('trace-feedback', 'No Langfuse configured'),
    reason('OAuth / password reset', 'No OAuth or SMTP provider configured'),
  ],
}
