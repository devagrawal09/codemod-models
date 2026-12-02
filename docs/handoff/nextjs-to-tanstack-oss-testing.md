# Handoff: testing the Next.js to TanStack Start migration on open-source apps

Written 2026-12-02 ~18:55 UTC, when Dev asked every thread to stop. Everything is pushed and nothing is running.

## Goal

Dev's asks, through the main chat:

- 11:46: "Keep building more models for more frameworks, including non js. Test migration workflow on more oss apps."
  This thread took the OSS testing half.
- 16:11: Dev said "Yes, add both" to the coordinator's question about both checks:
  - run each app's own test suite before and after the migration;
  - check the main pages in a headless browser (console errors, hydration warnings, client navigation).

The work had to:
- fix generic gaps in the workflow on codemod-models `main`;
- make the checks reusable;
- keep a scorecard of the results.

Ground rules:
- Commits are authored as Dev Agrawal <devagrawal09@gmail.com>, with no Claude attribution.
- No PRs or issues on the OSS repos, the codemod repo or codemod-models.

## What's done

All of it is on `devagrawal09/codemod-models`, branch `main`, package `packages/next/16-to-tanstack-start-1`:
https://github.com/devagrawal09/codemod-models

| Commit | What |
| --- | --- |
| 7daf865 | Fixes from rallly: proxy prefix rewrites, catch-all routes as `$.tsx`, svgr. |
| 8427b48 | Keeps next-intl's plugin around the config. |
| 91f138f | Fixes from Next.js Commerce. |
| 691e6b8 | Fixes from precedent. |
| 987f815 | Fixes from taxonomy. |
| f0531aa | Image routes take Next.js 14 image functions, plus other fixes. |
| ae15459 | **Stylesheet 404.** Tailwind 4 gives the server's copy of `globals.css` a different hash from the client's. The page linked a file that 404'd, and React 19 held the commit forever, so nothing hydrated. New `support/client-stylesheets.ts` is a Vite plugin that renames the server's references to the client's file names. Also adds `scripts/check-pages.mjs` and `scripts/try-on-app.sh`. |
| dc76c09 | **Proxy headers and actions.** `NextResponse.rewrite` and `next` now use Next.js's own headers (`x-middleware-rewrite`, `x-middleware-next`), which rallly's proxy tests read. A server action called outside a Start request (a unit test, a script) runs its body directly, as under Next.js: `serverAction(fn, arity, body)`. The page check also keeps cookies, sends browser headers and links module graphs one at a time. |
| 0ccb013 | **Page check output.** Follows same-site redirects, names redirect loops, groups repeated errors. `try-on-app.sh` force-stops a server that hangs on shutdown. |
| 7de5d6e | **Run order.** `try-on-app.sh` runs the prebuild step before the type check. |

Package tests: 62 pass. The package's own tsc has 9 errors, the same 9 as before this work.

**Results.** The scorecard is `/mnt/project-files/nextjs-to-tanstack/oss-scorecard.md` (second-pass table near the top):

- **rallly:** 1231 tests pass, 12 skipped, both before and after the migration. Before dc76c09, 7 failed after it. 0 type errors, and all 6 pages hydrate with client navigation.
- **saas-starter:** 0 type errors, 6 of 6 pages hydrate. Stripe errors on `/` and `/pricing`, because there's no real key.
- **taxonomy:** 10 type errors, 9 of 9 pages clean.
- **Next-js-Boilerplate:** 5 type errors. Its 2 unit tests pass before and after. 7 pages clean; the sign-in pages redirect to Clerk.
- **precedent:** 6 type errors. Clerk key missing, so `/nope` throws #419.
- **Commerce:** 0 type errors, but no page hydrates. Every page needs a Shopify store.
- **ai-chatbot:** 3 type errors. Every page loops through guest sign-in over plain http (see known issues).

## What's not done

- **No real browser.** The sandbox refuses the Chromium download (`PLAYWRIGHT_DOWNLOAD_HOST` points at a dead host). The page check runs in jsdom instead. That leaves out:
  - layout and CSS;
  - the apps' Playwright suites: rallly `test:integration`, Boilerplate e2e and its vitest "ui" project, and ai-chatbot's tests.
- **Commerce's error path.** With no store, the root layout's data fails. The client then throws React #441 and #185 and inserts a DIV into `#document`. Not tracked down: it may be the missing store alone, or the migrated root error rendering (the error UI may render outside the `shellComponent`).
- **ai-chatbot needs https to check.** See known issues.
- **Apps not run:** papermark and hashnode starter-kit (both pages router, which the workflow doesn't support). Both are cloned at `/home/claude/apps`, and that clone won't survive the session.

## Decisions waiting on Dev

1. **The page check in a real browser.** Options:
   - (a) Allow a Playwright Chromium download in the sandbox environment settings.
   - (b) Run `check-pages.mjs`'s checks with Playwright on Dev's machine or in CI.
   - (c) Keep jsdom.

   My pick is (a): the same script could take a `--browser` mode. jsdom catches hydration and navigation bugs, but not CSS or layout.
2. **The fallback for actions with no Start context** (dc76c09) matches Start's error message, "No Start context found". It's brittle if Start rewords that message. The alternative is to ask TanStack for a public way to tell whether a request context exists. My pick: keep it, and raise it with TanStack.
3. **Engine 2.1 gaps from the first pass**, not yet filed anywhere:
   - `files.list` walks `node_modules` (rallly 11s to 34s);
   - SgNode ranges are byte offsets;
   - a package can't export a step.

   These are already listed in the coordinator's memory as asks for Dev.

## How to resume

```bash
# 1. The workflow
git clone https://github.com/devagrawal09/codemod-models && cd codemod-models
cd packages/next/16-to-tanstack-start-1
npm install                     # jsdom for the page check; package-lock.json is gitignored
CODEMOD_BINARY=/path/to/codemod node --test tests/*.test.ts
node scripts/embed.mjs          # after any change under support/ (regenerates src/support/files.ts)

# 2. A codemod CLI with jssg 2.1 (codemod/codemod, branch engine/2.1, draft PR #2533)
git clone -b engine/2.1 https://github.com/codemod/codemod && cd codemod && cargo build   # target/debug/codemod

# 3. The apps (any upstream commit works; these were run at the commits below)
mkdir -p ~/apps && cd ~/apps
git clone https://github.com/lukevella/rallly          # 5b2311f
git clone https://github.com/nextjs/saas-starter       # 6e33e58
git clone https://github.com/vercel/commerce           # f7521d5
git clone https://github.com/shadcn-ui/taxonomy        # 298a885
git clone https://github.com/ixartz/Next-js-Boilerplate  # 0326d01
git clone https://github.com/steven-tey/precedent      # 3be4020
git clone https://github.com/vercel/ai-chatbot         # a8989b5

# 4. Postgres 16 on 127.0.0.1:5432, user postgres:postgres, with databases rallly, saas, chatbot
# 5. Env files in ~/runs/env/<app>.env (see the list below), then:
CODEMOD=/path/to/codemod/target/debug/codemod docs/handoff/oss-runs/all.sh          # all seven
CODEMOD=... docs/handoff/oss-runs/all.sh rallly                                      # one app
# One stage on an already-migrated checkout:
LOGS=~/runs/rallly packages/next/16-to-tanstack-start-1/scripts/try-on-app.sh docs/handoff/oss-runs/rallly.sh pages
```

**Env files.** Each one is built from the app's own `.env.example` with local or dummy values. They aren't committed, because they hold generated secrets.

- **rallly:** the `.env.example` values, with `NEXT_PUBLIC_BASE_URL=http://localhost:3123`, `DATABASE_URL` pointing at the local rallly database, and `SECRET_PASSWORD` set to any 32 characters.
- **saas-starter:** `POSTGRES_URL`, `AUTH_SECRET`, `STRIPE_SECRET_KEY` (dummy), `STRIPE_WEBHOOK_SECRET`, `BASE_URL`.
- **commerce:** `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_STOREFRONT_ACCESS_TOKEN`, `SHOPIFY_REVALIDATION_SECRET`, `COMPANY_NAME`, `SITE_NAME`. All dummy; a real store is needed for the page check.
- **taxonomy:** the `.env.example` names, plus `NODE_ENV=production` (Contentlayer).
- **Next-js-Boilerplate:** its `.env` as shipped.
- **ai-chatbot:** `POSTGRES_URL`, `AUTH_SECRET`, `AUTH_URL=http://localhost:3123`, `AUTH_TRUST_HOST=true`.
- **precedent:** none.

**Conf files.** `try-on-app.sh` documents its conf variables at the top. The confs used are in `docs/handoff/oss-runs/*.sh`; set `APPS` and `RUNS` for other locations. Stages run in this order:

`reset install test-before migrate install tsr prebuild tsc build pages test-after`

## Known issues and gaps

- **ai-chatbot loops.** Its `proxy.ts` calls `getToken({ secureCookie: !isDevelopmentEnvironment })`, so in production it looks for the `__Secure-` cookie name. Auth.js sets the plain name over http, so a production build on http loops. To check it, serve it over https.
- **`try-on-app.sh` commits.** It commits twice inside each app ("declare Next.js 15", "before the migration") with `--no-verify`, so the app's git hooks don't run. The reset stage drops those commits on the next run.
- **Restoring a cut stage.** Don't edit `try-on-app.sh` while it's running: bash reads the script as it goes.
- **No 14-to-15 workflow.** Apps on Next 13 or 14 are declared ^15 by hand (`NEXT15=1`) and run through `next/15-to-16` first.
- **Library upgrades.** These cause the remaining type errors (per the scorecard): Clerk 5 to 6, React 19 types, Radix Portal className, framer-motion 8 and react-markdown 8, Contentlayer.
- **Still unsupported in the workflow:**
  - pages router;
  - parallel and intercepting routes;
  - static `opengraph-image.png`;
  - `generateImageMetadata`.

## Where everything lives

- **Workflow and scripts:** codemod-models `main`, `packages/next/16-to-tanstack-start-1`:
  - `scripts/check-pages.mjs` (the page check);
  - `scripts/try-on-app.sh` (the runner);
  - `support/` (files written into apps);
  - `tests/`.
- **Run confs and the all-apps runner:** codemod-models `docs/handoff/oss-runs/`.
- **This doc:** `/mnt/project-files/handoff/test-nextjs-to-tanstack-start-on-oss-apps.md`. A copy is at codemod-models `docs/handoff/nextjs-to-tanstack-oss-testing.md`.
- **Scorecard:** `/mnt/project-files/nextjs-to-tanstack/oss-scorecard.md`.
- **Working notes:** `/mnt/project-files/.task-notes/cmsg_01TSPGaAriSnWz4JvYSbfq2RLWRKrw1r6kMdBTRLRHeWRP/working-notes.md`.
- **Lost when this session ends** (sandbox only):
  - the per-stage logs in `/home/claude/runs/<app>/`;
  - the migrated app checkouts in `/home/claude/apps/`.

  Both are reproducible with the steps above.
- **Related:** the codemod-app migration handoff is `/mnt/project-files/handoff/next-to-start-codemod.md`.
