# Handoff: oRPC models by major

## Goal

oRPC framework models for the public monorepo github.com/devagrawal09/codemod-models, following
`/mnt/project-files/framework-models/CONVENTIONS.md`:

- one package per major (`@codemod-models/orpc-<major>` in `packages/orpc/<major>`), each knowing only its own major;
- a migration codemod package `@codemod-models/orpc-1-to-2` in `packages/orpc/1-to-2`.

They cover routers, procedures and clients, including server-to-client links, and are built only on jssg public APIs.

## Done (all on `main`, no PRs; commits authored as Dev)

| Package | Commit | Specs |
| --- | --- | --- |
| `packages/orpc/1` (`@codemod-models/orpc-1`, oRPC 1.x, checked against 1.17.3) | [5d5e49f](https://github.com/devagrawal09/codemod-models/commit/5d5e49f) | 26 |
| `packages/orpc/2` (`@codemod-models/orpc-2`, pinned to 2.0.0-beta.54) | [6262fd3](https://github.com/devagrawal09/codemod-models/commit/6262fd3) | 26 |
| `packages/orpc/1-to-2` (migration) + README rows | [fc2b33b](https://github.com/devagrawal09/codemod-models/commit/fc2b33b) | 79 |

- All three packages typecheck.
- `packages/orpc/1-to-2` passes `codemod workflow validate`.
- Each package has README.md (API table with before/after code), GAPS.md (jssg gaps plus a "callback rules" section) and specs under `tests/`.
- orpc/1 also has an example workflow, `examples/rename-procedure`.

### Migration workflow (packages/orpc/1-to-2/workflow.ts)

1. A `forEachFile` step reads oRPC 1 error statuses (`readErrorStatuses`).
2. A function step merges them, one status per code (`mergeErrorStatuses`).
3. A `forEachFile` step runs `migrateFile` on every file containing "orpc".
4. A function step moves the `@orpc/*` dependencies to `^2.0.0-beta.54` (`--param version=...` overrides it) and adds the packages the new code imports.

The workflow outputs `{ changed, leftForYou }`.

What it rewrites:
- imports: moved packages and renamed exports;
- builders: `.route/.prefix/.tag` → `.meta(openapi...)`, `concat/mapInput/use(m, f)`, `lazy` → `os.lazy`, and the callable/actionable extension imports;
- middleware: `output` → `done({ output })`;
- errors: strips `status` and adds `errorStatuses` to handlers and to the OpenAPI generator;
- links: `url` → `origin` + `url`, and `clientInterceptors` → `transportInterceptors`;
- plugin defaults: batch `mode: 'streaming'`, retry `shouldRetry: true`, CORS echoing the origin;
- `rootInterceptors`;
- query utils: `path` → `prefix`, plus the `experimental_*` renames;
- `OpenAPIGenerator` options, keeping version 3.1.1;
- `safe()` third element: reported only.

## Not done

- **orpc/0 (0.x):** skipped on purpose. I offered it to Dev and got no answer.
- **Runtime check:** the migration hasn't been run on a real oRPC 1 app and then started on oRPC 2. The rewrites follow oRPC 2.0.0-beta.54's types and source. What isn't runtime-verified:
  - the merge order of `.meta(openapi.prefix(p))` on routers;
  - `filter(contract, path)` arguments.
- **Re-pin:** when oRPC 2 goes stable, re-pin orpc/2 and `DEFAULT_RANGE` in `packages/orpc/1-to-2/src/deps.ts`.
- **Upstream jssg fixes** for the gaps below. None are filed in Linear: Dev asked to be asked first.

## Decisions waiting on Dev

1. **Build orpc/0?**
   - Options: (a) skip it, since 0.x apps should go to 1 first; (b) add `packages/orpc/0` plus `0-to-1`.
   - My pick: (a), unless an app Dev cares about is on 0.x.
2. **Fix the jssg gaps in engine/2.1?** My pick: fix the `ensureImport` semicolon issue and the validator's function-step rule first. Both are small and other models hit them too.

## Resume

```bash
git clone https://github.com/devagrawal09/codemod-models && cd codemod-models
npm install
# CLI under test: built from codemod/codemod branch engine/2.1
#   (cd ~/codemod && pnpm --dir crates/cli/report-ui run build && cargo build -p codemod)
for d in 1 2 1-to-2; do (cd packages/orpc/$d && npm run typecheck && CODEMOD_BINARY=~/codemod/target/debug/codemod npm test); done
(cd packages/orpc/1-to-2 && ~/codemod/target/debug/codemod workflow validate -w workflow.ts)
# Try the migration on an app:
~/codemod/target/debug/codemod run ~/codemod-models/packages/orpc/1-to-2 --target <app>
```

## Known issues and gaps (details in each GAPS.md)

- `ensureImport` writes `;` in files without semicolons. `addImport` in `1-to-2/src/syntax.ts` strips it.
- An import added in place of a removed statement overlaps it. `migrateImports` replaces the statement instead.
- An edit at a byte offset has no file, and `ensureImport` edits are read-only. `replaceRange` is built from `node.replace()`.
- Removing an object's only property leaves `{  }`. The migration removes the whole argument instead.
- `workflow validate` doesn't count a function step that commits as runnable, so the workflow uses `forEachFile`.
- Statuses need a separate read pass, because `forEachFile` callbacks can't share state.
- The migration reports what it can't rewrite as `file:line` notes (README "Reported, not rewritten"). It doesn't attempt:
  - `@orpc/react` and `@orpc/experimental-*`;
  - Zod 3 with `@orpc/zod`;
  - `$route`, `$meta` and `$input`;
  - inline `use(m, f)`;
  - opaque link URLs;
  - `commonSchemas`.

## Where things live

- Code, docs and specs: github.com/devagrawal09/codemod-models, `packages/orpc/{1,2,1-to-2}`. Copy of this doc: `docs/handoff/orpc-models-by-major.md` there.
- Working notes: `/mnt/project-files/.task-notes/cmsg_01TSPGaAriSnWz4JvYSbfq2RQZ8YVoMS4F9hmqh7ndYhnt/working-notes.md`
- Conventions: `/mnt/project-files/framework-models/CONVENTIONS.md`
- Installed oRPC 1.17.3 and 2.0.0-beta.54 sources used to verify rules were in the session scratchpad, which won't survive. Reinstall with `npm i @orpc/server@1.17.3` / `@2.0.0-beta.54` to recheck.
