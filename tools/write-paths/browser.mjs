import { randomBytes, createHash } from 'node:crypto';
import { appendFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const [app, origin, output] = process.argv.slice(2);
const target = new URL(origin);
if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1' || Number(target.port) < 1024) {
  throw new Error('Refusing non-loopback or privileged-port browser target');
}
const require = createRequire(resolve(process.env.WRITE_PATHS_TOOL_DIR || '_battle/write-tools', 'package.json'));
const { chromium } = require('playwright');
const { Client } = require('pg');
const db = app === 'workout-cool' ? new Client({ connectionString: process.env.WRITE_PATHS_DATABASE_URL }) : null;
if (db && new URL(process.env.WRITE_PATHS_DATABASE_URL).hostname !== '127.0.0.1') throw new Error('Local database required');
const run = process.env.WRITE_PATHS_RUN;
const password = createHash('sha256').update(run || randomBytes(24)).digest('hex');
const isNext = output.includes('next-standalone');
const testEmail = `write-${run}-${isNext ? 'next' : 'start'}-${randomBytes(5).toString('hex')}@example.test`;
const nextEmail = `write-${run}-baseline@example.test`;
const redact = text => text.replaceAll(password, '[redacted]').replace(/write-[^@\s]+@example\.test/g, '[replay-user]');
const emit = row => appendFile(output, JSON.stringify(row) + '\n');
const query = async (sql, args) => (await db.query(sql, args)).rows;
const countWorkouts = async () => Number((await query(
  'SELECT count(*) FROM workout_sessions w JOIN "user" u ON u.id=w."userId" WHERE u.email=$1 AND w."endedAt" IS NOT NULL',
  [nextEmail],
))[0].count);
const account = async email => (await query('SELECT id, locale FROM "user" WHERE email=$1', [email]))[0];
async function addProgram() {
  const program = `replay-${randomBytes(6).toString('hex')}`;
  const sessionId = `${program}-session`;
  const localized = base => ['', 'En', 'Es', 'Pt', 'Ru', 'ZhCn'].map(suffix => `"${base}${suffix}"`).join(',');
  const six = value => Array(6).fill(value).join(',');
  await query(`INSERT INTO programs (id,${localized('slug')},${localized('title')},${localized('description')},category,image,
    level,type,visibility,"isPremium","updatedAt") VALUES ($1,${six('$1')},${six("'Replay program'")},${six("'Local fixture'")},
    'Replay','/images/default-og-image_en.jpg','BEGINNER','STRENGTH','PUBLISHED',false,now())`, [program]);
  await query(`INSERT INTO program_weeks (id,"programId","weekNumber",${localized('title')},${localized('description')})
    VALUES ($1,$2,1,${six("'Week one'")},${six("'Local fixture'")})`, [program + '-week', program]);
  await query(`INSERT INTO program_sessions (id,"weekId","sessionNumber","estimatedMinutes","isPremium",
    ${localized('slug')},${localized('title')},${localized('description')})
    VALUES ($1,$2,1,15,false,${six("'session-one'")},${six("'Session one'")},${six("'Local fixture'")})`,
  [sessionId, program + '-week']);
  await query(`INSERT INTO program_session_exercises (id,"sessionId","exerciseId","order",${localized('instructions')})
    SELECT $1,$2,id,1,${six("'Local fixture'")} FROM exercises ORDER BY id LIMIT 1`, [sessionId + '-exercise', sessionId]);
  return { program, sessionId };
}
const signup = '/en/auth/signup';
const signin = '/en/auth/signin';
const sessionUrl = '/api/auth/get-session';
const submit = page => page.locator('form button[type=submit]').click();
const waitFor = async (fn, timeout = 5500) => {
  const until = Date.now() + timeout;
  do {
    const value = await fn();
    if (value) return value;
    await new Promise(ok => setTimeout(ok, 180));
  } while (Date.now() < until);
  return null;
};

async function signIn(page) {
  await page.goto(signin);
  // React attaches form handlers after scripts load on cold production boot.
  await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
  await page.locator('[name=email]').fill(nextEmail);
  await page.locator('[name=password]').fill(password);
  await submit(page);
}

async function session(context, email = nextEmail) {
  const response = await context.request.get(origin + sessionUrl, { maxRedirects: 0 });
  const body = await response.json().catch(() => null);
  return { status: response.status(), authenticated: body?.user?.email === email };
}

// Hard fail closed for browser traffic that doesn't go through Playwright's
// route interception (e.g. redirect chains or speculative Chromium requests).
const denyProxy = createServer((_request, response) => response.writeHead(403).end());
denyProxy.on('connect', (_request, socket) => socket.destroy());
await new Promise((ok, fail) => denyProxy.once('error', fail).listen(0, '127.0.0.1', ok));
let browser;
try {
  browser = await chromium.launch({
    args: ['--disable-background-networking', '--dns-prefetch-disable', '--no-pings', '--disable-quic',
      `--proxy-server=http://127.0.0.1:${denyProxy.address().port}`, `--proxy-bypass-list=<-loopback>;${origin}`],
  });
  if (db) await db.connect();
  await writeFile(output, '');
  let signedInState;
  const flow = async (name, javascript, test, authenticated = false) => {
    // A browser's User-Agent: Start answers headless Chromium's default (HeadlessChrome) as a crawler,
    // with the whole page at once, which is not what a visitor with JavaScript off gets.
    const context = await browser.newContext({ baseURL: origin, javaScriptEnabled: javascript, serviceWorkers: 'block', locale: 'en-US',
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      storageState: authenticated ? signedInState : undefined });
    const blocked = new Set();
    const network = [];
    const networkFailures = [];
    const errors = [];
    // Install the guard on the context before even opening a page. Match only
    // the assigned port, including redirects; do not allow arbitrary localhost.
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      blocked.add(url.hostname);
      return route.abort('blockedbyclient');
    });
    await context.routeWebSocket('**/*', socket => socket.close());
    const page = await context.newPage();
    page.setDefaultTimeout(6500);
    page.on('response', response => {
      const request = response.request();
      const url = new URL(response.url());
      if (url.origin === origin && (request.method() !== 'GET' || request.isNavigationRequest() || url.pathname.startsWith('/api/'))) {
        network.push({ method: request.method(), path: url.pathname, status: response.status(),
          action: request.headers()['next-action'] != null ? 'next' : undefined, type: request.headers()['content-type'] });
      }
    });
    page.on('requestfailed', request => {
      const url = new URL(request.url());
      if (url.origin === origin) networkFailures.push({
        method: request.method(), path: url.pathname, error: request.failure()?.errorText,
      });
    });
    page.on('console', message => {
      if (message.type() === 'error' && !message.text().includes('ERR_BLOCKED_BY_CLIENT')) errors.push(redact(message.text().slice(0, 350)));
    });
    page.on('pageerror', error => errors.push(redact(error.message.slice(0, 350))));
    page.on('dialog', dialog => dialog.dismiss());
    let result;
    try {
      result = authenticated && !signedInState ? { result: 'not run', symptom: 'Blocked by sign-in' } : await test(page, context);
    } catch (error) {
      result = { result: 'fails', symptom: redact(error.message.slice(0, 700)) };
    } finally {
      const url = new URL(page.url());
      const visible = await page.locator('h1,h2,[role=alert]').allTextContents().catch(() => []);
      const forms = await page.locator('form').evaluateAll(nodes => nodes.map(node => ({
        action: node.hasAttribute('action') ? new URL(node.action).pathname : null,
        method: node.method, visible: !!node.getClientRects().length,
      }))).catch(() => []);
      await emit({ name, javascript, ...result, visible: visible.slice(0, 7).map(text => redact(text.slice(0, 180))),
        landed: url.origin === origin ? url.pathname : null,
        // Report the presence of auth fields in a GET URL, never their values.
        credentialQueryKeys: ['email', 'password', 'verifyPassword'].filter(key => url.searchParams.has(key)),
        forms, network, networkFailures, console: [...new Set(errors)].slice(0, 15), blocked: [...blocked].sort() });
      await context.close();
    }
  };

  if (app === 'nodejs-org') {
    for (const js of [true, false]) {
      await flow('dismiss announcement banner', js, async page => {
        // This pin contains a banner that expires at the start of Dec 16 UTC.
        // Keep the real UI test reproducible without modifying product data.
        await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
        await page.goto('/nodejs-website/en');
        const dismiss = page.getByRole('button', { name: /close|dismiss/i });
        if (!await dismiss.waitFor({ state: 'visible', timeout: 3500 }).then(() => true, () => false)) {
          return { result: 'fails', symptom: 'No dismissible banner rendered' };
        }
        await dismiss.click();
        await page.reload();
        const stored = await page.evaluate(() => !!localStorage.getItem('banner-dismissal'));
        return { result: stored && !await dismiss.count() ? 'works' : 'fails', stored };
      });
    }
    await flow('change theme', true, async page => {
      await page.goto('/nodejs-website/en');
      await page.getByRole('button', { name: 'Select theme' }).click();
      await page.getByRole('menuitem', { name: 'Dark' }).click();
      await page.reload();
      const persisted = await page.evaluate(() => localStorage.getItem('theme') === 'dark');
      const applied = await page.locator('html[data-theme=dark]').waitFor({ state: 'attached', timeout: 3500 }).then(() => true, () => false);
      return { result: persisted && applied ? 'works' : 'fails', persisted, applied };
    });
  } else {
    for (const js of [true, false]) {
      await flow('email sign-up', js, async (page, context) => {
        const email = js && isNext ? nextEmail : testEmail.replace('@', `${js ? '' : '-nojs'}@`);
        await page.goto(signup);
        if (js) await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
        for (const [name, value] of Object.entries({ firstName: 'Replay', lastName: 'Runner', email, password, verifyPassword: password })) {
          await page.locator(`[name=${name}]`).fill(value);
        }
        await submit(page);
        const persisted = !!await waitFor(() => account(email), js ? undefined : 700);
        if (persisted) await page.waitForURL(/\/(?:profile|onboarding)(?:[/?#]|$)/, { timeout: 3500 }).catch(() => {});
        const followup = await session(context, email);
        const redirected = /\/(?:profile|onboarding)(?:[/?#]|$)/.test(page.url());
        return { result: persisted && redirected ? 'works' : 'fails', persisted, redirected, followup,
          symptom: !persisted ? 'No user row created' : !redirected ? 'Account created, but no profile/onboarding redirect' : undefined };
      });
      await flow('email sign-in', js, async (page, context) => {
        if (!await account(nextEmail)) return { result: 'not run', symptom: 'Run Next sign-up first: baseline account unavailable' };
        await signIn(page);
        const authenticated = await waitFor(async () => (await session(context)).authenticated, js ? undefined : 700);
        const followup = await session(context);
        if (js && authenticated) signedInState = await context.storageState();
        return { result: authenticated ? 'works' : 'fails', followup,
          symptom: authenticated ? undefined : 'Follow-up session GET has no authenticated user' };
      });
    }
    await flow('deny tracking', true, async (page, context) => {
      await page.goto('/en');
      const deny = page.getByRole('button', { name: /^(deny|decline|refuse|reject)$/i });
      if (!await deny.count()) return { result: 'not run', symptom: 'ConsentBanner is not mounted at this pin' };
      await deny.click();
      const persisted = !!await waitFor(async () => (await context.cookies()).find(cookie => cookie.name === 'tracking-consent'));
      return { result: persisted ? 'works' : 'fails', persisted, symptom: persisted ? undefined : 'No tracking-consent cookie' };
    });
    await flow('create and save workout', true, async page => {
      const before = await countWorkouts();
      await page.goto('/en');
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
      await page.getByText('Barbell', { exact: true }).first().click();
      await page.getByRole('button', { name: /continue/i }).click();
      // The hit shape is a curved SVG path; the center of its bounding box
      // can be transparent or in a different muscle. Target its UI group.
      await page.locator('#muscle-illustration g:has(> path[d^="M 77.00,190.50"])').dispatchEvent('click');
      await page.getByRole('button', { name: /continue/i }).click();
      await page.getByRole('button', { name: /start workout/i }).click();
      await page.getByRole('button', { name: /finish set/i }).first().click();
      await page.getByRole('button', { name: /finish (the )?(session|workout)/i }).click();
      const persisted = !!await waitFor(async () => await countWorkouts() > before);
      return { result: persisted ? 'works' : 'fails', persisted, symptom: persisted ? undefined : 'No completed workout row' };
    }, true);
    await flow('enroll and start a program session', true, async page => {
      const user = await account(nextEmail);
      const { program, sessionId } = await addProgram();
      try {
        await page.goto(`/en/programs/${program}/session/session-one`);
        await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
        await page.getByRole('button', { name: /^start session$/i }).click();
        const persisted = !!await waitFor(async () => (await query(
          `SELECT p.id FROM user_session_progress p JOIN user_program_enrollments e ON e.id=p."enrollmentId"
           WHERE e."userId"=$1 AND p."sessionId"=$2`, [user.id, sessionId],
        )).length);
        return { result: persisted ? 'works' : 'fails', persisted, symptom: persisted ? undefined : 'No program enrollment/session progress row' };
      } finally {
        // Do not change the next layout's anonymous /programs GET fingerprint.
        await query('DELETE FROM user_program_enrollments WHERE "programId"=$1', [program]);
        await query('DELETE FROM programs WHERE id=$1', [program]);
      }
    }, true);
    await flow('change profile language', true, async page => {
      const locale = (await account(nextEmail)).locale === 'es' ? 'pt' : 'es';
      await page.goto('/en/profile');
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
      await page.locator('[data-tip]:has(svg.lucide-languages) [role=button]').first().click();
      await page.getByRole('button', { name: locale === 'es' ? /Español/ : /Português/ }).first().click();
      const persisted = !!await waitFor(async () => (await account(nextEmail)).locale === locale);
      return { result: persisted ? 'works' : 'fails', persisted, symptom: persisted ? undefined : 'User locale unchanged in DB' };
    }, true);
    await flow('profile update (mobile API)', true, async page => {
      await page.goto('/en/profile');
      const firstName = `Replay${randomBytes(4).toString('hex')}`;
      const status = await page.evaluate(async firstName => (await fetch('/api/user/profile', {
        method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ firstName }),
      })).status, firstName);
      const persisted = (await query('SELECT "firstName" FROM "user" WHERE email=$1', [nextEmail]))[0]?.firstName === firstName;
      return { result: status === 200 && persisted ? 'works' : 'fails', status, persisted };
    }, true);
    await flow('workout delete (mobile API)', true, async page => {
      const user = await account(nextEmail);
      await page.goto('/en/profile');
      // Own an isolated, empty workout fixture for the API probe so a UI save
      // failure cannot silently remove coverage of DELETE.
      const id = `replay-${randomBytes(10).toString('hex')}`;
      await query('INSERT INTO workout_sessions (id, "userId", "startedAt", "endedAt") VALUES ($1,$2,now(),now())', [id, user.id]);
      const status = await page.evaluate(async id => (await fetch(`/api/workout-sessions/${id}`, { method: 'DELETE' })).status, id);
      const removed = !(await query('SELECT id FROM workout_sessions WHERE id=$1', [id])).length;
      return { result: status === 200 && removed ? 'works' : 'fails', status, removed };
    }, true);
    for (const name of ['OAuth sign-in', 'email delivery/reset', 'payment/RevenueCat/webhooks', 'external contact or sponsorship']) {
      await emit({ name, result: 'not run', symptom: 'Requires an external provider' });
    }
  }
} finally {
  await browser?.close();
  denyProxy.close();
  if (db) await db.end();
}
