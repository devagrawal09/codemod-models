# dev/next-start-approved-0915 at e75a41ee

This branch is local only, in the worktree `_battle/approved`. Nothing is pushed, and `dev/next-start-integration` is untouched.

## Order on 175b88bf
1. `01446c97`: isolation (fast-forward).
2. `18c95761`: merge of `be77e84a` (no conflicts).
3. `3e73404e`: cherry-pick of `b9886d52`.
4. `1e2333c9`: the `/vault` row in the page-check live test is now a real assertion.
5. `9c357e3d`: merge of `55410270` (no conflicts).
6. `4e426a91`: merge of `21ae6e64`. It's a superset of the isolation in `01446c97`, and the identical changes merged cleanly.
7. `e75a41ee`: cherry-pick of `2909392e`, the spliit fix from my branch.

The re-embedded stand-ins matched after every step.

## Conflicts and resolutions
- **b9886d52, `workflow.ts` `emitMissingPage`:** kept both sides. The route has `notFound({ routeId: rootRouteId })`, plus the note and `staticData: { nextToStartNoPage: true }`.
- **b9886d52, `tests/shapes.test.ts`:** the expected route text includes both lines.
- **b9886d52, `tests/built-apps.test.ts`:** the incoming hunk also carried the CSRF test (from `e6193b7c`) and the path-spelling test (from `21c3352d`). Neither commit is on this branch, so I took only b9886d52's own layout-only test.
- **b9886d52, `README.md`:** the incoming wording assumes the path-spelling fix is in. I kept the shared "Path-based protection isn't safe" item and moved the layout-only hole to "Fixed".
- **21ae6e64, `workflow.ts` `appCode`:** one block. The redirect work (`42199e91`) keeps the `next/link` and `next/navigation` stand-ins for a file with an invalid hook. Our side had nothing there; the conflict is only neighbouring context. I took the block.
- **55410270:** merged cleanly.

The conflict resolutions are also written into the cherry-pick's and the merge's commit messages.

## Results on e75a41ee
- **Typecheck:** tsc clean.
- **Unit:** 335 pass, 12 skipped, 0 fail.
- **Boundary tests:** 16 of 16 on CLI 2.2.1. They weren't run on 2.3.0: that binary is outside my grants, and 2.3.0 isn't on npm.
- **`test:built`:** passes. That includes `streaming-parity` ("Production response assertions passed"), the stand-in inventory and runtime checks, and the isolation canary ("use-server action implementations never ship in public assets").
- **Isolation canary, run on its own:** passes.
- **`stand-in-runtime.mjs --browser`:** passes, and names all 8 invalid RSC hook calls.
- **Built suite, unformatted (`NEXT_TO_START_FORMAT=none`):** 10 pass, 1 todo (FormData). This includes the page-check live test with `/vault` as a real row, and the layout-only test.
- **Built suite under the alternate formatter** (prettier installed in 9 fixtures): 10 pass, 1 todo.
- **spliit** (`f293974bb3f0`; `prisma generate` run on its own, install scripts ignored):
  - builds on this head, with the facade in place;
  - `featureFlags.ts` emits `export type { RuntimeFeatureFlags } from './featureFlags.next-action-implementation.server'`;
  - the map is stamped into the server bundle, and the actions are on their pages;
  - the server starts and answers 500 only on its own `POSTGRES_PRISMA_URL` environment check.
- **morphic acceptance:**
  - sign-up writes the user row and lands signed in on `/`;
  - anonymous feedback from `/` writes its row;
  - 0 refusals logged and 0 page errors; only Google Fonts was blocked.

## The spliit fix (2909392e on my branch, e75a41ee here)
- **Cause:** my plugin's own rule, without the facade. It skipped type-only exports when listing what a module exports, so a plain import of a type from an action module looked like a missing export.
- **Type-only exports:** they now count as importable names: `type`, `interface`, `declare`, `export { type X }` and `export type { X } from`. They're never actions and add no graph edge. Enums stay values. `export type * from` makes the export list open.
- **Unknown names:** a name exported in no form is now one deduplicated build warning instead of a build error.
- **Tests:** the unit rows have a "use server" module with an action, a type alias, an interface, a `declare`, `export { type X }`, a type re-export, an enum and a const. They're imported without `type` by a Server Component page, a Client Component (also through a barrel) and another action file. On the old plugin the test fails at those imports.
- **Facade:** no change needed. It already re-exports types with `export type { … } from` the implementation file, and the fix accepts that shape.

## On my branch only (not here)
- `ae85f3ac`: the formatting inventory, in `packages/next-16-to-tanstack-start-1/docs/formatting-audit.md`.
- `7dfe8316`: the hint fixture imports types from its "use server" module without `type`. It hasn't been run live yet.

## Process note
One root `npm install` on this branch, the first one, before the first install log, used the default `~/.npm` cache by mistake. Every other install used a cache inside the workspace.
