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

### Regression controls

| Case | Next | Built Start | `vite dev` |
| --- | --- | --- | --- |
| Action after shallow push to `/other` or `/room/b?q=old` | Posts to the visible URL, returns `ok:a`, keeps the room mounted | Posts with the mounted `/room/a?q=old` hint; same result and room | Same as built |
| Revalidating action after those pushes | Returns `ok:a`, renders `/other` or `room:b:old` | Posts with the mounted hint, then loads the visible route; same result and tree | Same as built |
| Bare TanStack `router.invalidate()` | Not applicable | Reloads root and room data with the mounted hint, keeping the shallow URL and room | Same as built |
| Guarded shallow URL | No protected content; ordinary reload, refresh, push and revalidation redirect to `/other?denied=guarded`. Same-tree Back/Forward are request-free; cross-tree Back restores the shallow room from cache | Same UI; cross-tree Back fetches the room using its mounted anchor | Same as built |
| Revalidating action on an unmatched shallow URL | POST `/guarded/not-served` gets 404; action runs, caller gets `null`, root 404 renders | POST on the mounted anchor returns `ok:a`; root 404 renders locally, with no follow-up data request in this fixture | Same as built |
| Proxy blocks visible URL | POST `/other` → 307 → POST `/login` 200. Action returns `ok:a`; only the revalidating variant renders login | POST on mounted anchor returns `ok:a`. Only the revalidating variant loads `/other` and follows the proxy redirect to login | Same as built |
| Invalid URL for either native method | Both calls throw `SecurityError`, make no request, and keep the URL and mounted tree. For cross-origin input, the pathname hook still updates | Same exception and no request; hooks stay unchanged too | Same as built |
| `basePath: "/mount"` | The prefix stays in the URL through push, Back/Forward, cross-tree Back and reload | Same; cross-tree Back refetches the original route under the prefix | Same as built |
| Shallow push outside `/mount` | Push and Back/Forward keep the room without requests. Reload gets a document 404; refresh tries Flight first. Revalidation POSTs to the visible URL and runs the action before the 404 | Push and traversal are request-free. Reload and refresh get a document 404 at the exact URL; revalidation POSTs with the mounted hint, then gets the same document 404 | Same as built |
| App state with `__tempLocation`, `__TSR_index`, `__TSR_key`, and `key` | All app fields round-trip; Next also includes its own fields. Action POSTs to the visible URL | `history.state` returns exactly the supplied value; the fields cannot mask the router's location. The action POST keeps the mounted hint | Same as built |
| App listeners on Back/Forward between app-made entries | Event state and `history.state` retain app fields plus Next's own. Capture, bubble and `onpopstate` all see them | All listeners see the exact app payload, including listeners registered before hydration. Hash-only traversal also exposes that payload through `history.state` in `hashchange` | Same as built |
| `navigation.currentEntry.getState()` | Separate state: a classic history write does not set it. Next can clear an explicitly set value when it replaces the entry during traversal | The adapter leaves the Navigation API alone. Independently written values survive shallow Back/Forward | Same as built |
| Edit, then shallow push and Back | Next dev patched the layout without reloading the document; history stayed shallow | Not applicable | Editing generated `src/router.tsx` reloaded the document; subsequent push and Back sent no requests |
| Link to unmatched `/nope` or `/docs/nope`, computed root `lang` (Next 16.2 control) | Document load; root + 404, `lang="fr"`, no errors | Same-document navigation; `loadDocumentAttributes` GET for the unmatched hint returns 200 with `lang="fr"`; root + 404, no errors | Same as built |

The mounted root-loader refusal and the unmatched-URL refusal were separate. In the first, an action ran successfully but its old revalidation path invalidated the mounted room. The root loader's GET carried the valid `/room/a?q=old` hint. The page checker rejected it because `loadRoot` takes no params but the matched child had `id=a`. Start transported the refusal as an error in an HTTP 200 response; React's error boundary removed the room tree. The checker now compares only the params declared by the route that owns the function, so neither root functions nor ancestor layouts need the child's params. A successful revalidating action also loads the visible route instead of invalidating the mounted tree. For the unmatched case, there is no matched page in the first place; only the root route's functions run for that URL, with the app's proxy still applied.
