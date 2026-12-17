# Native browser history parity

Measured in macOS Chromium with Next.js 16.3.8, the migrated Start production build, and `vite dev`. Starting URL and rendered page: `/room/a?q=old`, `room:a:old`. The app's own `history.state` field survives both methods and traversal.

| Method | URL written | Request on write | Hooks after write: pathname · search · params | Back / Forward | Reload |
| --- | --- | --- | --- | --- | --- |
| `pushState` | Other page `/other` | None | `/other` · empty · `id=a` | Original URL / `/other`; same tree, no request | Request; renders Other, params empty |
| `pushState` | Different param `/room/b?q=old` | None | `/room/b` · `q=old` · `id=a` | Original URL / new URL; same tree, no request | Request; renders `room:b:old`, `id=b` |
| `pushState` | Search only `/room/a?q=new` | None | `/room/a` · `q=new` · `id=a` | Original URL / new URL; same tree, no request | Request; renders `room:a:new`, `id=a` |
| `pushState` | Hash only `/room/a?q=old#anchor` | None | `/room/a` · `q=old` · `id=a` | Original URL / new hash; same tree, no request | Request; same room and params |
| `pushState` | Missing page `/no-such-page` | None | `/no-such-page` · empty · `id=a` | Original URL / missing URL; same tree, no request | Request; renders 404 |
| `replaceState` | Other page `/other` | None | `/other` · empty · `id=a` | Previous entry / replaced URL; same tree, no request | Request; renders Other, params empty |
| `replaceState` | Different param `/room/b?q=old` | None | `/room/b` · `q=old` · `id=a` | Previous entry / replaced URL; same tree, no request | Request; renders `room:b:old`, `id=b` |
| `replaceState` | Search only `/room/a?q=new` | None | `/room/a` · `q=new` · `id=a` | Previous entry / replaced URL; same tree, no request | Request; renders `room:a:new`, `id=a` |
| `replaceState` | Hash only `/room/a?q=old#anchor` | None | `/room/a` · `q=old` · `id=a` | Previous entry / replaced hash; same tree, no request | Request; same room and params |
| `replaceState` | Missing page `/no-such-page` | None | `/no-such-page` · empty · `id=a` | Previous entry / replaced URL; same tree, no request | Request; renders 404 |

For `replaceState`, the previous entry is a separate entry at the original URL, inserted by the fixture so traversal can be tested. Back and Forward restore the corresponding pathname/search hooks and app state; `useParams` keeps `id=a` while the original tree is mounted.

The encoded catch-all control starts at `/many/a%2Fb/c` and shallow-pushes `/other`. `usePathname` changes to `/other` without a request, but `useParams().parts` remains `["a%2Fb", "c"]`, including the original catch-all boundaries.

An explicit router push or refresh after the write loads the currently displayed path and search. Removing only a hash via push needs no request; refresh at the fragment fetches fresh page content and retains the fragment. The Link still loads its own destination. The chat case starts a save POST, changes the URL to the future chat without requesting its route, then reloads after the save and sees the new chat.

The guarded-layout control starts on `/room/a?q=old`. A native `pushState` to `/guarded` leaves the room mounted and sends no request. A subsequent `router.refresh()` fetches the pushed URL and runs its layout guard: without the fixture access cookie, the guard redirects to `/other?denied=guarded`. Next, built Start, and `vite dev` give the same result.

### Measured differences

- **Back across a real navigation:** Next restored the shallow entry's original tree from cache. Start restored that same tree, hooks, and app state, but re-fetched the original route; Forward also re-fetched. This keeps TanStack's normal loading policy and is functionally correct, though it can cost an extra request. It does not affect request-free Back/Forward between shallow entries on the same tree.
- **Explicit navigation to an unmatched URL:** Next requested Flight and rendered 404. Start's router already knows the route is unmatched and reaches the same visible 404 locally. This avoids work without changing the document reload result or weakening route guards.
- **Action after a shallow push to a proxy-blocked URL:** Next posts to the visible `/other`, gets a `307` to `/login`, and repeats the POST there. The action runs at `/login` and returns `ok:a`; with no revalidation the mounted room stays on screen. Start posts to a server function with the mounted `/room/a?q=old` page hint, so `/other`'s proxy rule does not run for the action itself. The action runs and returns the same value without a redirect. A revalidating action then loads the visible URL, so its proxy rule can redirect that load.

The executable expectations are in [`tests/tools/history-parity.mjs`](../tests/tools/history-parity.mjs).

### Review rows pending replay on the merged branch

- After shallow pushes to `/other` and `/room/b?q=old`, call the mounted room's action as-is, revalidate from it, and (Start only) call bare `router.invalidate()` in a separate run. Start's POST and bare-invalidate GETs use `/room/a?q=old`; the GETs after successful action revalidation use the visible URL. The guarded and unmatched revalidation rows distinguish a full route load from simply re-running the mounted loaders.
- The guarded layout has independent reload, refresh, and router-push rows, and Back/Forward rows both within the shallow tree and across a real navigation. The fixture checks that the guard redirects on a real load and watches for protected content accidentally rendering.
- Both native history methods get cross-origin and unparseable URLs. The probe captures the native and wrapped exceptions and the resulting URL, hooks, tree, state, and request count.
- Run `next` and `start` again with `--base-path` for `/mount`: shallow push, Back/Forward, Back across a real navigation, and reload. The history layer restores the public, prefixed anchor, and Router strips the prefix when it matches the route.
- Run `dev` for an edit to the generated `src/router.tsx`, then shallow push and Back. `next-dev` runs the comparable edit to the Next layout, followed by the same history operations. The result records whether either dev server performed a document reload.
