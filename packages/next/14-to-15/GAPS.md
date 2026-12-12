# Gaps in the Next.js 14 to 15 migration

No jssg gaps of its own: the helper only composes the two models, whose gaps are in their GAPS.md files. The test harness writes each step into a temp workflow, where Node can't resolve the workspace packages by bare name, so it imports both models by the absolute path `import.meta.resolve` gives.

## Next.js 15's `awaitRequestApis` and the ASI hazard

`awaitRequestApis` (next-15) turns `cookies().set(...)` at the start of a statement into `(await cookies()).set(...)`. After a line with no semicolon that reads as a call of the line before. `migrateRequestApis` adds a `;` in front of such an edit (`;(await cookies()).set(...)`). The same hazard is in `next-15-to-16`, which calls `awaitRequestApis` as it is; the fix belongs in next-15 and next-16.

## Dot's fixtures it doesn't match

The specs in `tests/dot.test.ts` run every fixture of Dot's `next14-to-15-async-request` codemod (batch-6): 18 file fixtures and 14 app fixtures. 13 give Dot's expected file exactly. The rest hold what the helper does today:

- **Props types aren't rewritten to `Promise<...>`.** The helper awaits each read where it is (`(await params).slug`); Dot also rewrites the props type (`params: Promise<{ slug: string }>`, or `Omit<Props, "params"> & { params: Promise<Props["params"]> }` for a named type) and awaits once into a local (`const params = await nextParams`). The code runs on 15 either way; the types only check after Dot's rewrite. Fixtures: `route-context`, `page-props`, `metadata-and-async-route`, `layout-local-interface`, `aliased-route-handler`, `optional-search-params`, and `unused-typed-props` (unread props, which only Dot's type rewrite touches).
- **A value passed on as it is isn't awaited.** `getTopic(headers(), cookies())` and `titleFor(params)` hand the request value to a helper (`access: "passed"`), so the helper leaves the file; on 15 that helper gets a Promise. Dot awaits the argument, or awaits `params` into a local. Fixtures: `async-helper-input`, `helper-with-params`, `typed-helper-todo`.
- **No TODO comments.** Where the helper won't make a change (a client component, a helper Next.js doesn't call, a callback inside an async function), it throws with `file:line` and the workflow lists the message in `leftForYou`; the file is left as it was. Dot writes a `/* TODO(next15-async-request): ... */` comment in the file instead. Fixtures: `async-bounds`, `client-synchronous`, `sync-helper-todo`, `client-entry-props`.
- **`require("next/headers")` isn't read.** The model finds `next/*` APIs through ES imports only, so a CommonJS file is unchanged; Dot leaves a TODO. Fixture: `commonjs-review`.
- **A shadowed name is skipped without a note.** `async function f(cookies) { cookies() }` isn't Next.js's `cookies`, so the file is unchanged; Dot leaves a TODO to look at it. Fixture: `shadowing`.
- **A page called locally is still awaited.** `const preview = () => Page({ params: { id: "x" } })` passes plain props; the helper awaits `params` anyway (awaiting a plain object gives it back, so the call still works), where Dot leaves the page with a TODO. An expression-bodied page (`export default ({ params }) => <span>{params.slug}</span>`) becomes an async arrow; Dot leaves a TODO. Fixtures: `async-local-call`, `local-call-contract`, `expression-body-review`.
