# jssg gaps hit by the Next.js 16 model

Each entry gives what the model needed, the workaround it uses, and what jssg would need. All were hit on engine/2.1 at 0701ef8.

## API gaps

- **`insertAfter()` on an object's `pair`, or on an `import_specifier`, adds a line instead of a list item.** It inserts `\nkey: value` with no comma.
  - Workaround: replace the last pair's last token with `token, key: value`, on a new line when the object is multi-line (`src/config.ts` `addPair`, `src/edits.ts` `replaceNextImport`).
  - jssg needs: objects and named imports treated as lists, as the docs promise for "a list".
- **`code()` parses a template as a statement.** `code("experimental: { ppr: true }")` becomes a labeled statement, and the commit fails its syntax check.
  - Workaround: pass plain text, not `code()`.
  - jssg needs: `code()` parses for the place it lands (a pair inside an object), or takes the place as an option.
- **`files.list()` globs read `[slug]` as a character class.** Every dynamic Next.js route has brackets, and `entryPoints` globs say brackets are literal, so the two disagree.
  - Workaround: list the router's directory and filter by prefix (`moveRoute`).
  - jssg needs: literal brackets in `files.list`, matching `entryPoints`, or an escape.
- **`EntryPointRule.files` has no `{a,b}` alternation.** `app/**/{page,layout}.tsx` matches nothing.
  - Workaround: one rule per file name and extension, about 90 per app (`src/entries.ts`).
  - jssg needs: brace alternation.
- **`entryPoints(lang, { rules })` takes one rule set per step.** A model can't call it itself without conflicting with the codemod's call or another model's.
  - Workaround: `getEntryPointRules()` returns rules for the caller to merge.
  - jssg needs: rules that add up within a step, or rule sets keyed by name.
- **`EntryPointRule` can't select by directive.** Every export of a `"use server"` module is a server action that the client calls, but such a module can be any file.
  - Workaround: none. `findServerActions` finds them, but `entryPoints` can't count them.
  - jssg needs: a `directives: ["use server"]` selector, like `decorators`.
- **A rule that names a kind the grammar lacks throws `` `rule` is not configured correctly ``, naming neither the rule nor the kind.** This happens for JSX kinds in a `typescript` file.
  - Workaround: skip JSX queries for `.ts` files (`findNavigations`).
  - jssg needs: the error names the kind, and an `any:` with an unknown kind skips that branch.
- **There is no step-scoped cache that callbacks share.** Each `forEachFile` callback is its own isolate, so `appOf()` and `layoutsOf()` re-read package.json, the lockfile and the route list per file. The inventory takes about 50s on a 900-file app (debug build).
  - Workaround: a per-isolate cache. A codemod can also compute routes in one step and pass them as JSON.
  - jssg needs: a read-only value a step computes once and every callback sees, or `lookup()`-style results for non-node data.

## Tooling gaps

- **`codemod/testing` cuts a build error to its first stderr line, so a workflow that doesn't build fails with only `codemod::cli::error`.**
  - Workaround: run `codemod workflow harness` by hand to see the message.
  - jssg needs: the whole diagnostic in the thrown error.
- **The build check rejects `files.read` in a top-level function of a workflow file that only steps call** ("uses 'files' … outside a step").
  - Workaround: define the helper inside the step.
  - jssg needs: the check follows calls, or flags only top-level calls.

- **`Declaration.installed()` gives null, with no hint why, when the lockfile's root entry doesn't declare the package.** A test lockfile with `"": {}` silently falls back to the range's lowest version, so a lockfile spec can pass without reading the lockfile.
  - Workaround: test lockfiles declare `next` in their root entry.
  - jssg needs: `installed()` resolves through the lockfile's `node_modules/next` entry, or reports why it couldn't link the declaration.

## Callback rules and entry-point parameters

These are places where the model would declare "argument N is called with value V", or the values an entry point's parameters get, if jssg grows that. With them, `typeOf`, `dataflow` and the caller walk could resolve what today needs name matching.

- **Page, layout, template, default (`app/**`):** argument 0 is `{ params: Promise<P>, searchParams: Promise<S> }`. P comes from the route's segments: `app/[org]/[...rest]/page.tsx` gives `{ org: string; rest: string[] }`. `findRequestApis` finds `params` reads by position today and can't follow `props` once it's handed on (`access: "passed"`).
- **Route handler `GET`/`POST`/…:** argument 0 is a `Request` (`NextRequest`), and argument 1 is `{ params: Promise<P> }`.
- **`generateMetadata` / `generateViewport`:** argument 0 is `{ params, searchParams }`, and argument 1 is the parent metadata.
- **`generateStaticParams`:** each element of its returned array flows into the page's `params`. This is a rule between two entry points of the same route.
- **proxy (and the deprecated middleware):** argument 0 is a `NextRequest`, and argument 1 is a `NextFetchEvent`.
- **Server actions:** every export of a `"use server"` module (and every inline `"use server"` function) is called from the client with serialized arguments. With `<form action={fn}>` or `formAction={fn}`, argument 0 is `FormData`.
- **`after(cb)` (`next/server`):** `cb` is called with no arguments after the response.
- **`unstable_cache(fn, keys)`:** the returned function calls `fn` with the same arguments.
- **`dynamic(() => import("./x"))` (`next/dynamic`):** the loader is called with no arguments, and the module's default export is rendered as a component, so `./x`'s default export is reachable.
- **Pages router `getServerSideProps` / `getStaticProps`:** argument 0 is the context (`params`, `query`, `req`, `res`). Their returned `props` become the page component's argument 0, again a rule between two entry points of one file.

## Config data versus literal values

A known array of strings is not a known set of extensions. Even an immutable
`const suffixes = ['entry.tsx']; export default { pageExtensions: [...suffixes, 'entry.ts'] }`
remains unproved. Compare the literal and mutated variants in the migration's
`tests/conventions.test.ts` before adding a value proof for this case.

### Static image modules

The source reader does not evaluate custom loader functions, package aliases,
resource queries, ambient module declarations or the contents of an asset.
`tests/static-image-modules.test.ts` separates loader selection from recognized
request syntax. For a disabled image loader, check webpack and Turbopack
separately: Next 16.2 can still render an object under Turbopack after removing
the global types, while webpack without a replacement loader fails to parse it.
Static redirect analysis leaves imported object properties unproved: `as const` does not freeze a value or establish runtime ownership.
