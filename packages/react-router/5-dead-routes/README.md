# @codemod-models/react-router-5-dead-routes

Lists every `<Route>` of each React Router 5 app in the target, how many links reach it, and the
ones no link reaches. It is a small codemod built only on
[`@codemod-models/react-router-5`](../5), to show the model works on its own, outside a migration.

```bash
codemod workflow run -w packages/react-router/5-dead-routes/workflow.ts -t /path/to/app
codemod workflow run -w packages/react-router/5-dead-routes/workflow.ts -t /path/to/app --param remove=true
```

The step's output, per app:

```json
{ "app": ".", "routes": [{ "file": "src/App.tsx", "line": 10, "path": "/legacy", "exact": false, "links": 0 }],
  "dead": [{ "file": "src/App.tsx", "line": 10, "path": "/legacy", "exact": false, "links": 0 }],
  "kept": [], "skipped": [] }
```

- A link is `<Link to>`, `<NavLink to>`, `<Redirect to>` or `history.push/replace` whose URL the model
  can match (`linksTo`). A template's `${...}` matches any one segment.
- Never dead: catch-alls (no `path`), `/`, and paths that aren't string literals. Those are reached by
  typing a URL or opening the app, or the model can't read them (they're in `skipped`).
- Direct `history.push/replace` and `props.history.push/replace` (including `this.props.history`)
  might be navigation through injected route props. Their absolute string destinations protect
  matching routes without counting as proven links; an unknown destination protects every route and
  is reported in `skipped`. This check doesn't follow renamed or passed-around history props.
- Links built at runtime (`to={url}`), `<a href>` and server redirects don't count, so check a route
  before removing it. `remove=true` uses `removeRoute` only after checking the app's reported links
  and possible history prop navigation.

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod node --test "tests/**/*.test.ts"
```
