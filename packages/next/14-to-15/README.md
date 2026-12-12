# @codemod-models/next-14-to-15

Moves a Next.js 14 app to Next.js 15. It is a codemod package: `workflow.ts` runs the whole migration, and `src/index.ts` exports its helper so other workflows can compose it. The helper reads with `@codemod-models/next-14` and writes with `@codemod-models/next-15`; the 15 model is created with `{ checkVersion: false }`, because the app's package.json still declares 14 until the last step bumps it.

## Run it

```bash
codemod workflow run -w packages/next/14-to-15 -t path/to/app --dry-run   # drop --dry-run to write
```

The workflow, in order:

1. Finds every package whose `next` is on 14 (monorepos included; an app already on 15 is left alone).
2. In every script file of those apps: awaits each request API read synchronously (`cookies()`, `headers()`, `draftMode()`, `params`, `searchParams`) and makes the functions around them async, and types the `params` and `searchParams` props of pages, layouts, metadata functions, generated metadata images and route handlers as Promises. It also changes an App Router entry's `runtime = "experimental-edge"` to `"edge"`.
3. Bumps `next` (and `eslint-config-next` where declared) to `^15.0.0` in those apps' package.json.

It returns `{ apps, leftForYou }`: `leftForYou` lists, with `file:line` and why, each request API read it would not await on its own (such as a client component, a helper Next.js doesn't call itself, a synchronous callback, or a route prop passed on to another component without awaiting). Each of those files keeps its code and gets a `/* TODO(next15-async-request): ... */` comment at the top saying what to look at.

```diff
  // app/[id]/page.tsx
- export default function Page({ params }: { params: { id: string } }) {
-   return <p>{params.id}</p>;
- }
+ export default async function Page({ params: nextParams }: { params: Promise<{ id: string }> }) {
+   const params = await nextParams;
+   return <p>{params.id}</p>;
+ }

  // app/api/route.ts
- export function GET() { return new Response(cookies().get("a")?.value); }
+ export async function GET() { return new Response((await cookies()).get("a")?.value); }

  // package.json
- "next": "^14.2.0"
+ "next": "^15.0.0"
```

## Helpers

```ts
import { migrateRequestApis, requestApiTodo } from "@codemod-models/next-14-to-15";
```

| Helper | Does |
| --- | --- |
| `migrateRequestApis(node)` | `cookies().get()` → `(await cookies()).get()`; a destructured `params` awaited once into a local (`const params = await nextParams`), other `params` reads in place (`(await props.params).id`); props types made Promises (`params: Promise<{ id: string }>`, or `Omit<Props, "params"> & { params: Promise<Props["params"]> }` for a type of the file); functions made async (with a `;` in front where a line would start with `(` after one without a semicolon); throws with `file:line` for a read it can't await safely, and when the file's app isn't on 14 |
| `requestApiTodo(node, error)` | For a file `migrateRequestApis` threw on: a `/* TODO(next15-async-request): ... */` comment under the file's directives, worded for a client component, a synchronous helper, or a read it couldn't place; nothing when the file has one |

It returns changes for `commitChanges()` and commits nothing. Run it before `next` is bumped: it reads with the 14 model, which throws for an app whose package.json already declares 15.

```ts
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { migrateRequestApis } from "@codemod-models/next-14-to-15";

export default async () => {
  await step("Await request APIs", forEachFile({ include: "app/**/*.tsx" }, (file) => {
    commitChanges(migrateRequestApis(parse(file).root()));
  }));
};
```

## Not covered

A `cookies()` or `headers()` value passed to a helper as it is isn't awaited; GAPS.md has this and the rest of what Dot's `next14-to-15-async-request` codemod does that this doesn't. Other changes the 15 upgrade asks for are left to you: React 19, `fetch` and GET route handlers no longer cached by default, `experimental.serverComponentsExternalPackages` → `serverExternalPackages`, `experimental.bundlePagesExternals` → `bundlePagesRouterDependencies`, `@next/font` → `next/font`, `NextRequest` `geo` and `ip` removed, and `useFormState` → `useActionState`.

## Tests

39 specs: the helper's own rules, the workflow end to end on an inline app, and all 32 of Dot's fixtures (`tests/dot.test.ts`; 25 give Dot's output exactly, GAPS.md says why the rest differ).

```bash
npm test
npm run typecheck
```
