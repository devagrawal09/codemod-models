# Shared-head write-path replay (`1804abda`, CLI 2.3.0)

The migration packages were unchanged from `1804abda`; this is a harness-only
round. [INVENTORY.md](INVENTORY.md) lists the pinned exports, route methods and callers.
`*.write.jsonl` under `_battle/logs` retains the per-attempt browser evidence
(no request bodies, credentials, cookies or query values).

## workout-cool `960055dc09a2`

Start columns: production build in checkout, only `.output` at the same absolute
build path (source/dependencies removed), then relocated `.output`.

| Flow | JS | Next checkout | Start checkout | Start same path | Start relocated |
|---|---|---|---|---|---|
| Email sign-up | on | works | works | works | works |
| Email sign-in | on | works | works | works | works |
| Email sign-up | off | fails: form hidden | fails: GET (crawler answer, see below) | fails: GET | fails: GET |
| Email sign-in | off | fails: form hidden | fails: GET (crawler answer, see below) | fails: GET | fails: GET |
| Create and save workout | on | works | works | works | works |
| Enroll and start program session | on | works | works | works | works |
| Change profile language | on | works | works | works | works |
| Profile update (mobile API) | on | works | works | works | works |
| Workout delete (mobile API) | on | works | works | works | works |

| UI / persistence | Next request | Start request |
|---|---|---|
| Sign-up created a user and reached `/profile`. Immediate session GET: unauthenticated on Next, authenticated on isolated Start. | `POST /en/auth/signup` 200 (`next-action`, plain values) | `POST /_serverFn/…` 200 (JSON) |
| Sign-in left the sign-in route for `/`; `GET /api/auth/get-session` 200 returned the authenticated replay user. | `POST /api/auth/sign-in/email` 200 (JSON) | Same |
| Workout builder completed a workout; a new row with `endedAt` persisted in Postgres. | Action POSTs `/en` 200 | Action POSTs `/_serverFn/…` 200 |
| Start session on a locally seeded program persisted both enrollment and session progress. | Action POSTs to the program session URL 200 | Action POSTs `/_serverFn/…` 200 |
| Language picker persisted the new `user.locale`. | Action POSTs `/en/profile` and `/profile` 200 | Action POSTs `/_serverFn/…` 200 |
| Profile first name updated in Postgres. | `PUT /api/user/profile` 200 | Same |
| Owned fixture workout row removed. | `DELETE /api/workout-sessions/<fixture>` 200 | Same |

No console errors were recorded for the passing JS-on writes in the original and
relocated runs. Third-party font requests were blocked. The two authenticated
mobile API probes used the browser's real session; the website settings and
workout UIs do not call those endpoints. The Next account was created by its UI
and reused as an independent sign-in control; the Start sign-up accounts were
distinct.

In the captured write round, all three Start layouts returned matching URL
statuses. One GET fingerprint differed: the checkout's later program write
left a seeded program in the DB for the isolated `/en/programs` reads. The
harness now removes that setup data after its persistence assertion.

**New finding: GET credential exposure.** On Next with JS disabled, the auth
headings load with HTTP 200, but the inputs and submit control stay hidden behind
streamed Suspense. On Start both forms are visible. They have no action/method
and submit an ordinary GET back to their auth URL (200, with no account or
session persisted). Those inputs include named password fields, so unrestricted
fallback GET puts credentials in the query, not merely a failed write. The
replay does not log URL query values. This doesn't involve native `FormData`:
the real forms call plain-object actions or JSON endpoints from `onSubmit`.

**Correction (2026-12-21): the Start columns of the two JS-off rows are the
answer a crawler gets, not a visitor.** This replay's browser sent headless
Chromium's default `User-Agent` (`HeadlessChrome`). Start's renderer takes
that for a crawler (the `isbot` list) and sends the whole page at once, so the
forms were in place and usable; Next streams to it as to any browser. On a
fixture of the same shape (a Client Component provider that wraps the page in
`<Suspense>` and suspends, around a client-only form with no `method`), with
JavaScript off in Chromium:

| `User-Agent` | Next | Start |
|---|---|---|
| Chrome | form hidden | form hidden |
| `HeadlessChrome` (Playwright's default) | form hidden | form usable; submit is a GET with `email` and `password` in the query |

With JavaScript on, the form worked on all four. The package's built suite
keeps this (`client-suspense-form` in `tests/tools/streaming-parity.mjs`), and
`browser.mjs` now sends a Chrome `User-Agent`. The workout-cool rows above
were not re-run with it.

Not run: OAuth, email delivery/verification/password reset, Stripe/RevenueCat
and webhooks, and contact/feedback/sponsor forms needing Resend. The consent
banner is defined but not mounted at this pin. The password-change component
also has no mounted web caller. Admin mutations, remaining mobile API endpoints,
and account/session variants are inventoried, not an exhaustive runtime sweep.
No upload flow exists at this pin.

## nodejs.org `41d716f0c7d9`

Three GET-only routes and no app server actions, uploads, or submitted mutation
forms. The real writes are browser settings: `banner-dismissal` and `theme`.
The runner uses the announcement's original date window (fixed browser clock,
no changes to the app). In the Next control both JS-on settings persist after
reload. With JS off there is no dismissible banner, and there is no native form
to submit. All reported attempts use the `/nodejs-website/en` route.

| Flow | JS | Next | Start checkout | Start same path | Start relocated | Start workspace CWD |
|---|---|---|---|---|---|---|
| Dismiss announcement | on | persists | persists | persists | persists | persists |
| Dismiss announcement | off | not rendered | not rendered | not rendered | not rendered | not rendered |
| Change theme to dark | on | persists | persists | persists | persists | persists |

After clicking close, the banner stayed hidden and `banner-dismissal` was set
after reload. After changing theme, `theme=dark` persisted and the reloaded
document applied `data-theme="dark"`. The JS-on flows each saw two document GETs
(initial and reload), both 200; the JS-off flow saw one 200. No mutation request
was made. Next logged `net::ERR_EMPTY_RESPONSE` on both JS-on flows without
affecting persistence; Start logged no console errors. The Start JS-off runs
recorded module loads blocked by the browser.

All 41 Start URL probe records matched byte for byte across checkout, same-path
`.output` only, relocated `.output`, and the relocated workspace-CWD control.
The isolated runs had no ancestor `node_modules`. No new write-path regression
was found for this app.
