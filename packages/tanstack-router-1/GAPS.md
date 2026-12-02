# jssg gaps hit by the TanStack Router model

Found while building on codemod engine/2.1 (Dec 2). Each item says what the model does today.

## Callback rules and entry-point parameters

These are the places where a declared callback rule or return-value model (the caller-walk
proposal) would replace hand-written resolution:

- **`useNavigate()` results.** `const navigate = useNavigate(); navigate({ to })`. The model finds
  `navigate` by walking `symbols().definition` from the call's callee to its declarator and
  checking that the initializer is a `useNavigate()` call bound to the router. A rule like
  "`useNavigate` returns a navigate function" would let jssg answer "is this callee a navigate?"
  for destructured, passed-down and wrapped navigates too (a `navigate` passed as a prop to a child
  component is missed today).
- **`router.navigate()`.** Same walk, for `useRouter()` and `createRouter()` results. A router
  passed through context or imported from another module (`import { router } from './router'`)
  resolves through `symbols()`, but a router taken from a parameter (`function go(router)`) does
  not: that is an entry-point parameter whose type only the router's callers know.
- **`Route.useSearch()` and friends.** `Route` is resolved to its `createFileRoute()` definition
  through `symbols().definition`, including across files. `getRouteApi('/posts').useSearch()`
  works by id. A route object passed as a parameter (`function Comments({ route })`) is missed.
- **Loader and `beforeLoad` parameters.** `loader: ({ params, context, deps }) => ...` gets its
  shape from the route (`params` from the path, `deps` from `loaderDeps`, `context` from parent
  routes). A rule saying "the first parameter of a route option callback is the route's match
  context" would let `moveRoute` rename `params.postId` inside loaders, which it leaves alone now.
- **`createLink(Component)`.** The model treats the result as a `Link`. A rule "`createLink` returns
  a component with `Link`'s props" would cover it without special casing.
- **`validateSearch` adapters.** `validateSearch: zodValidator(schema)` or a Valibot schema: the
  search type comes from another library. The model records the node only; a community rule from
  the zod model could give the shape.

## Workspace edits

- **`files.read()` includes pending changes; edits are against the step-start text.** A helper
  that reads a file another commit in the same step created or moved can't make edits for it.
  The model reads route files through `files.read()` and documents "edit a route before you change
  its files in the same step".
- **No derived files.** `routeTree.gen.ts` is generated from the route files. The model runs
  `tsr generate` as a shell step after the edits. That needs `child_process`, downloads the CLI
  with `npx` when the project doesn't declare it, and is skipped in a dry run, so the tree's change
  never shows in a dry-run diff. A jssg hook for "regenerate after this step", or letting a shell
  step run in a dry run against a scratch copy, would fix both.
- **`insertAfter` treats an object property as a statement.** Adding a route option after the
  last property produced a syntax error, and replacing the last property overlaps an edit inside
  its value. The model makes a zero-width edit by taking `node.replace(node.text())` and moving
  its range and text. An ast-edit helper that inserts a list item (object property, array
  element, argument, import specifier) with the right separator would remove the trick.
- **`code()` holes can't take a pair.** `code("{ $A, b: 1 }", { A: pair })` doesn't parse, since
  templates are expressions. Same fix as above.

## Hosts and entry points

- **The workflow body can't import a module that imports `codemod/files`.** A model that reads
  files can't also export a shell task for the body. The model ships a second, body-safe entry
  (`@codemod-models/tanstack-router-1/tree`) that imports only `codemod/workflow`. Other models with
  setup or generator steps will need the same split; worth a line in CONVENTIONS.md, or a
  bundler that only rejects the step-only module when the body actually calls it.
- **`dependencies()` is not available on the Node host.** Version detection uses
  `codemod/deps` and works on quickjs; specs run on quickjs.
- **`tsr generate` reads only `tsr.config.json`.** Projects configured in their bundler config
  get a temporary `tsr.config.json` for the run. Not a jssg gap, but a shell step can't pass a
  file to a command without writing it into the target.

## Not covered

- Virtual file routes (`virtualRouteConfig`): the route tree is built by code in
  `@tanstack/virtual-file-routes`; reading it would need evaluating that config.
- Non-literal navigation targets: `to={`/posts/${id}`}` or a `to` from a variable. A crawl over the
  value's definitions could follow constants; the model doesn't.
