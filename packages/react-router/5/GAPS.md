# Gaps in the React Router 5 model

One line each: what the model needed, the workaround, what jssg would need. The jssg gaps the React
Router 6 model lists (separate roots per parse, no per-step cache, namespace import definitions,
`kind()` typing, `runCallback` keeping one file's edits) apply here too; see
[../6/GAPS.md](../6/GAPS.md).

- **Raw `{ startPos, endPos, insertedText }` edits can't be committed.** codemod 2.2's `commitChanges()` refuses an edit with no file ("made on parsed text"). Workaround: every edit comes from a node (`node.replace(...)`, `ast-edit`). jssg: say so in the `Edit` type, or attach the file of the root the positions came from.
- **TypeScript parameter properties don't transpile.** A class with `constructor(readonly x: T)` fails to load in the engine ("Unsupported syntax"); `tsc` accepts it. Workaround: plain fields. jssg: transpile them, or name the construct in the error.
- **A `.js`/`.jsx` file parsed as `javascript` has no `type_identifier`**, so a rule naming it throws "`rule` is not configured correctly". Workaround: the model reads JavaScript as TSX (like the React Router 6 model) and the migration parses with `{ language: "tsx" }`. jssg: an unknown kind in an `any:` rule could match nothing.

## Not read (never guessed)

- **Route paths that aren't string literals** (`${match.path}/edit`): `dynamicPath`, listed in `appOf(node).skipped`. v5 apps nest routes this way in child components; the model doesn't follow `match.path` into them.
- **Optional params, wildcards and regexps in paths** (`/:id?`, `/files/*`, `/:id(\d+)`): `pathFeatures()` names them, and matching answers null.
- **Routes declared through `react-router-config`** (`renderRoutes(routes)`) and wrapper components around `<Route>` (`<PrivateRoute>`): not routes to the model.
- **`withRouter(Component)`, `useRouteMatch`, `useLocation`, `useParams`**: found as API uses (`findApiUses`), with no further meaning.
- **Links whose URL is built at runtime** (`to={url}`) reach no route; `<a href>` isn't a link.
