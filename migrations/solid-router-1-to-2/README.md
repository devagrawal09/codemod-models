# @codemod-models/solid-router-1-to-2

Migrates Solid Router 1.x code (the component API of `@solidjs/router` 0.10
to 1.x) to 2.x: `<Router>` and `<Route>`s become a module-level
`createRouter({ routes })`, `<A>` becomes `<a>`, a returned `<Navigate>`
becomes a `useNavigate()` call, `createAsync` becomes `createMemo`, and
imports follow. It reads with `@codemod-models/solid-router-1`, and writes 2.x
code with `codemod/ast-edit`.

## Run it

```sh
codemod run .
```

`workflow.ts` visits every JS/TS file that mentions `@solidjs/router`, skips
files whose package isn't on 1.x (already on 2.x, or no router declared),
and commits `migrateFile(root)`. It does not bump `@solidjs/router` in
package.json.

## Compose it

`src/index.ts` exports each helper, so another workflow can run a subset:

```ts
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { solidRouter as router1 } from "@codemod-models/solid-router-1";
import { canMigrateLink, migrateImports, migrateLink } from "@codemod-models/solid-router-1-to-2";

export default async function workflow() {
  await step(forEachFile({ language: "tsx", include: ["src/**/*.tsx"] }, (file) => {
    const root = parse(file).root();
    commitChanges([
      ...migrateImports(root),
      ...router1().findLinks(root).filter(canMigrateLink).flatMap(migrateLink),
    ]);
  }));
}
```

Each helper returns changes for `commitChanges()` and never commits. It
throws, naming the file and line, when a rewrite can't be done safely;
`canMigrate*` says so first, so a codemod can migrate what it can and leave
the rest. `migrateImports` plans one import rewrite per file that the other
helpers share, so commit it with them.

Each helper returns changes for `commitChanges()` and never commits. It throws,
naming the file and line, when a rewrite can't be done safely; `canMigrate*`
says so first, so a codemod can migrate what it can and leave the rest.

| Helper | Does | Leaves for a person |
| --- | --- | --- |
| `migrateImports(root)` | Drops imports every use of which migrates, renames `cache` → `query`, `action` → `formAction`, `useCurrentMatches` → `useRouteMatches`, moves `redirect`, `reload`, `json` (as `respond`) to `@solidjs/web`, and adds what the other helpers use. Run it with them. | Throws on `useSubmission`, `createAsyncStore`, `createMemoryHistory` and 1.x `createRouter`: 2.x has no mechanical replacement. |
| `migrateRouter(router)` | Moves `<Router>` and its `<Route>`s to a module-level `createRouter({ routes })`; `root` becomes a render prop, `base`, `rootPreload` and `preload={false}` become options, `HashRouter` and `MemoryRouter` pass `hashHistory()` and `memoryHistory()`. | Routes using names declared inside a function (they can't move to module scope), spread props, unknown props. |
| `migrateLink(link)` | `<A>` → `<a>`, `noScroll` → `noscroll`, object `state` → `JSON.stringify(...)`. | `activeClass`, `inactiveClass` and `end`: styling moves to CSS on `[data-active]` or `[aria-current="page"]`. |
| `migrateNavigate(navigation)` | A returned `<Navigate href>` → `useNavigate()(href, { replace: true })` during setup. | A `<Navigate>` inside other JSX, or with a function `href`. |
| `migrateCreateAsync(call)` | `createAsync(fn)` → `createMemo(fn)`. | Calls with options (`initialValue`, `deferStream`). |

1.x `<A>`s get `active` and `inactive` classes by default; 2.x `<a>`s don't. A
stylesheet that targets `.active` needs a person.

`migrateFile(root)` runs them all, each filtered by its `canMigrate*`.
`RENAMED`, `MOVED_TO_WEB` and `REMOVED` list the 1.x exports that change.

### Before and after

```tsx
// before
import { Router, Route, A } from "@solidjs/router";
render(() => (
  <Router root={App}>
    <Route path="/" component={Home} />
  </Router>
), document.body);
const nav = <A href="/a" noScroll>a</A>;

// after
import { createRouter, intentPreload } from "@solidjs/router";
const Router = createRouter({
  routes: [
    { path: "/", component: Home },
  ],
  preloadLinks: intentPreload(),
});
render(() => (
  <Router>{(props) => <App {...props} />}</Router>
), document.body);
const nav = <a href="/a" noscroll>a</a>;
```

## Tests

`CODEMOD_BINARY=/path/to/codemod npm test` runs every spec through the
engine/2.1 CLI.
