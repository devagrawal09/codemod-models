# @codemod-models/next-15-to-16

Moves a Next.js 15 app to Next.js 16. It is a codemod package: `workflow.ts` runs the whole migration, and `src/index.ts` exports each step's helper so other workflows can compose them. Every helper reads with `@codemod-models/next-15` and writes with `@codemod-models/next-16`; the 16 model is created with `{ checkVersion: false }`, because the app's package.json still declares 15 until the last step bumps it.

## Run it

```bash
codemod workflow run -w migrations/next-15-to-16 -t path/to/app --dry-run   # drop --dry-run to write
```

The workflow, in order:

1. Finds every package whose `next` is on 15 (monorepos included; an app already on 16 is left alone).
2. Moves each app's `middleware.ts` to `proxy.ts` and renames its `middleware` export to `proxy`.
3. In every script file of those apps: awaits each request API read synchronously and renames the `next/cache` APIs 16 made stable.
4. Bumps `next` (and `eslint-config-next` where declared) to `^16.0.0` in those apps' package.json.

It returns `{ apps, leftForYou }`: `leftForYou` lists, with `file:line` and why, each request API read it would not await on its own (a client component, or a helper Next.js doesn't call itself).

```diff
- middleware.ts                                   + proxy.ts
- export function middleware(req) {}              + export function proxy(req) {}

  // app/[id]/page.tsx
- export default function Page({ params }) { return params.id; }
+ export default async function Page({ params }) { return (await params).id; }

  // app/data.ts
- import { unstable_cacheTag } from "next/cache";
+ import { cacheTag } from "next/cache";

  // package.json
- "next": "^15.0.0"
+ "next": "^16.0.0"
```

## Helpers

```ts
import { migrateCacheApis, migrateMiddlewareToProxy, migrateRequestApis } from "@codemod-models/next-15-to-16";
```

| Helper | Does |
| --- | --- |
| `migrateMiddlewareToProxy(nodeOrPath)` | The app's middleware.ts → proxy.ts; a declared `middleware` and its uses, or the alias in `export { handler as middleware }`, → `proxy`. Nothing without middleware.ts; throws when proxy.ts exists or the app isn't on 15 |
| `migrateRequestApis(node)` | `cookies().get()` → `(await cookies()).get()`, `params.id` → `(await params).id`, functions made async; throws with `file:line` for a read it can't await safely |
| `migrateCacheApis(node)` | `unstable_cacheTag` → `cacheTag`, `unstable_cacheLife` → `cacheLife` from `next/cache`, with their uses |
| `CACHE_RENAMES` | The `next/cache` renames as a table |

Each returns changes for `commitChanges()` and commits nothing. Run them before `next` is bumped: they read with the 15 model, which throws for an app whose package.json already declares 16.

```ts
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { migrateRequestApis } from "@codemod-models/next-15-to-16";

export default async () => {
  await step("Await request APIs", forEachFile({ include: "app/**/*.tsx" }, (file) => {
    commitChanges(migrateRequestApis(parse(file).root()));
  }));
};
```

## Not covered

Other changes the 16 upgrade asks for are left to you: removed `next lint`, renamed or removed next.config options (`experimental.dynamicIO`, `experimental.ppr`, runtime configs, AMP), `revalidateTag`'s new second argument, and `default.js` for parallel route slots.

## Tests

4 specs: one per helper rule, and the workflow end to end on an inline app.

```bash
CODEMOD_BINARY=<engine/2.1 build>/codemod node --test "tests/**/*.test.ts"
pnpm typecheck
```
