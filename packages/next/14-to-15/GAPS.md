# Gaps in the Next.js 14 to 15 migration

No jssg gaps of its own: the helper only composes the two models, whose gaps are in their GAPS.md files. The test harness writes each step into a temp workflow, where Node can't resolve the workspace packages by bare name, so it imports both models by the absolute path `import.meta.resolve` gives.

## Dot's fixtures it doesn't match

The specs in `tests/dot.test.ts` run every fixture of Dot's `next14-to-15-async-request` codemod (batch-6): 18 file fixtures and 14 app fixtures. 25 give Dot's expected file exactly (with `requestApiTodo`'s comment where the helper throws, as the workflow writes it). The rest hold what the helper does today:

- **A `cookies()` or `headers()` value passed on as it is isn't awaited.** `getTopic(headers(), cookies())` hands the request value to a helper (`access: "passed"`), so the helper leaves the file; on 15 that helper gets a Promise. Dot awaits the argument (`getTopic((await headers()), (await cookies()))`, fixture `async-helper-input`), or leaves a TODO when the helper's parameter is typed as the synchronous value (`h: ReturnType<typeof headers>`, fixture `typed-helper-todo`). (A destructured `params` handed to a helper of the same file is awaited into a local first, as Dot does.)
- **`require("next/headers")` isn't read.** The model finds `next/*` APIs through ES imports only, so a CommonJS file is unchanged; Dot leaves a TODO. Fixture: `commonjs-review`.
- **A shadowed name is skipped without a note.** `async function f(cookies) { cookies() }` isn't Next.js's `cookies`, so the file is unchanged; Dot leaves a TODO to look at it. Fixture: `shadowing`.
- **A page called locally is still awaited.** `const preview = () => Page({ params: { id: "x" } })` passes plain props; the helper awaits `params` in place and leaves the props type (awaiting a plain object gives it back, so the call still works), where Dot leaves the page with a TODO. An expression-bodied page (`export default ({ params }) => <span>{params.slug}</span>`) becomes an async arrow with its props type made a Promise; Dot leaves a TODO. Fixtures: `async-local-call`, `local-call-contract`, `expression-body-review`.
