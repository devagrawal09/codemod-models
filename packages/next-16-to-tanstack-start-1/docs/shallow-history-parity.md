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

An explicit router push or refresh after the write loads the currently displayed path and search. Removing only a hash via push needs no request; refresh at the fragment fetches fresh page content and retains the fragment. The Link still loads its own destination. The chat case starts a save POST, changes the URL to the future chat without requesting its route, then reloads after the save and sees the new chat.

### Measured differences

- **Back across a real navigation:** Next restored the shallow entry's original tree from cache. Start restored that same tree, hooks, and app state, but re-fetched the original route; Forward also re-fetched. This keeps TanStack's normal loading policy and is functionally correct, though it can cost an extra request. It does not affect request-free Back/Forward between shallow entries on the same tree.
- **Explicit navigation to an unmatched URL:** Next requested Flight and rendered 404. Start's router already knows the route is unmatched and reaches the same visible 404 locally. This avoids work without changing the document reload result or weakening route guards.

The executable expectations are in [`tests/tools/history-parity.mjs`](../tests/tools/history-parity.mjs).
