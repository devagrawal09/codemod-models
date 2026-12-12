# @codemod-models/react-router-5-to-6

Moves a React Router 5 app to React Router 6. It reads with
[`@codemod-models/react-router-5`](../5) and writes with [`@codemod-models/react-router-6`](../6)
(created with `{ checkVersion: false }`, since package.json still declares 5 until the bump).

It rebuilds, on the models, the standalone `react-router-5-to-6` codemod (Dot's batch 7), and its 17
fixtures are this package's specs, each run twice for idempotence.

```bash
codemod workflow run -w packages/react-router/5-to-6/workflow.ts -t /path/to/app
```

## What it changes

A file migrates whole or not at all. When anything in it can't move safely, it gets one
`// TODO(react-router-5-to-6): <reason>` comment at the top (after directives) and no other edit,
and later runs leave it alone. The workflow returns those files as `leftForYou`.

| v5 | v6 |
| --- | --- |
| `<Switch>` of flat routes with disjoint paths | `<Routes>` |
| `<Route exact path="/a" component={A} />`, A a local function with no parameters | `<Route path="/a" element={<A />} />` |
| `<Route path="/a"><A /></Route>` (prefix match) | `<Route path="/a/*" element={<A />} />` |
| last `<Route>` without a path, or a non-exact `/` | `<Route path="*" ... />` |
| `<Redirect to="/x" />` | `<Navigate to="/x" replace />` (no `replace` with `push`) |
| `<Redirect exact from="/old" to="/x" />` in a `<Switch>` | `<Route path="/old" element={<Navigate to="/x" replace />} />` |
| `const history = useHistory()`, calls in `on*` handlers | `const navigate = useNavigate()`; `push(url, state)`, `replace(url)`, `goBack()`, `goForward()`, `go(n)` |
| the imports | renamed in place: `Switch` to `Routes`, `Redirect` to `Navigate`, `useHistory` to `useNavigate`; aliases kept |

`package.json`: `react-router-dom` (and `react-router`) go to `^6.30.0` and `@types/react-router-dom`
/ `@types/react-router` are removed, only in apps where no file was left for you.

## Left for you

Overlapping or ranked-vs-ordered paths, apps with multiple `<Switch>` trees (they might nest through
components, even across files), `render`, function children, components
that take props (they may read `match`), imported components, dynamic, optional or regexp paths,
`location` on `<Switch>`, redirects with state or a dynamic `from`, history read at render time or
kept (`history.location`, `listen`), `withRouter`, `useRouteMatch`, `Prompt`, namespace imports and
`require()`. So are `StaticRouter`, `matchPath`, the low-level `Router`, `NavLink`'s v5 styling and
matching props (including `exact`: check trailing slash behavior when moving to `end`), and any
`Link` or `NavLink` destination other than a plain absolute path.
Remove the TODOs only after handling the cases they flag; every run reports existing TODOs and waits
to bump the package until they're gone. The workflow doesn't remove the `history` dependency.
See [GAPS.md](GAPS.md).

## Helpers

`src/index.ts` exports each piece for other workflows: `migrateFile(root)` (the whole file, as
`{ changes, left }`), `migrateSwitch`, `migrateHistory`, `v6PathOf(route)`, `v6RouteOf`,
`v6NavigateOf`, `navigateCallOf(use, name)`, with `REASONS`, `RENAMES` and `TODO`.
Workflows rewriting many files can pass `{ multipleSwitchTrees }` to `migrateFile` after checking
`rr.switches` once per app.

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod node --test "tests/**/*.test.ts"
```

`tests/fixtures/<case>/{input,expected}.tsx` are Dot's fixtures, unchanged. `tests/workflow.test.ts`
runs `workflow.ts` on a `.jsx` app (Dot's workflow fixture), on one with a file left for you, and on
an app already on 6.
