# Handoff: React framework model

Written 2026-12-02 ~19:00 UTC, when work was stopped at Dev's request. Nothing is running. Everything is on GitHub.

## Goal

A community React model for jssg codemods, built only on jssg 2.1's public APIs (`codemod/ast-grep`, `codemod/ast-edit`, `codemod/workflow`, `codemod/deps`). Its read side finds components, hooks, props, state, effects and context; its write side has edit helpers that return `CommitChange[]`. It covers React 18 and 19. It was one of several framework models built in parallel to the shared conventions (`/mnt/project-files/framework-models/CONVENTIONS.md`). Dev's rules: no models built into jssg, a model knows only its own framework, and tests are readable specs with one rule per test.

## Where it is now

**`devagrawal09/codemod-models`, branch `main`** (private), head `95b2700` when this was written. The model was later split by major (one major per package, as the repo's README describes), by a session other than this one. All of this thread's final code, including its last fixes, is in the split:

| Package | Path | Tests |
| --- | --- | --- |
| `@codemod-models/react-18` | `packages/react/18` | 30 pass |
| `@codemod-models/react-19` | `packages/react/19` | 31 pass (adds `use`, `useActionState`, `<Ctx value>`) |
| `@codemod-models/react-18-to-19` | `packages/react/18-to-19` | 10 pass: the migration helpers plus `workflow.ts`, an end-to-end React 18 → 19 codemod |

I re-ran all three test suites against the engine/2.1 CLI at handoff time. All 71 pass and all three typecheck.

**This thread's original single-package version** (`@jssg-models/react`, both majors in one package, 40 specs) is pushed as branch `archive/react-single-package` on `devagrawal09/codemod-models`, commit `9e74a73`. Its history is unrelated to `main`. It's kept only as a record and is superseded by `packages/react/*`; don't merge it. The same commit is in `/mnt/project-files/framework-models/react/react.bundle`.

## What's done

- **Read:**
  - `findComponents`: function, arrow, class, `memo`/`forwardRef`/`lazy`, and anonymous default exports.
  - `componentOf` and `isComponent`.
  - `findHookCalls`, with `builtin` decided per major.
  - `findCustomHooks`, `findState`, `findEffects`, `findMemos`, `findRefs`.
  - `findContexts`, `contextOf`, `findContextUses`.
  - `propsOf`, `findElements`, `findAttributes`, `declarationOf`, `usagesOf` (across files), `apiOf`, `versionOf`.
- **Write:**
  - `renameProp`: covers destructuring, `props.x`, `this.props.x`, JSX attributes in every file and `createElement`. It throws on spreads and value uses unless `{ unresolved: "leave" }`.
  - `removeProp`, `addAttribute`, `renameComponent`, `setDependencies`.
  - `pruneImports(root, edits)`: returns the full edit list, rewriting any React import another edit touched.
- **18 → 19 migrations:**
  - `migrateForwardRef`, `migrateContextProvider`, `migrateUseContext`, `migrateUseFormState`.
  - `migrateRender`, for both `render` and `hydrate`.
  - `migrateDefaultProps`, `removePropTypes`, `migrateTestUtilsAct`.
- **React APIs are recognized only through import bindings:** aliases, namespace imports and `require`.
- **GAPS.md** in each package lists 12 jssg gaps with their workarounds, and a "Callback rules" section with five places where caller-walk or community callback rules would help.
- **Findings added to CONVENTIONS.md:**
  - the `accepts()` fallback for version detection;
  - `runWorkflow` for testing edits to other files;
  - cross-file `references` quirks.

## What's not done

- **No type-only import:** `migrateForwardRef` adds `import { Ref } from "react"` rather than `import type`, because `ensureImport` has no type-only option. This breaks under `verbatimModuleSyntax`.
- **Untested paths:**
  - `migrateRender`'s `hydrate` path;
  - `renameProp` on class components (`this.props`);
  - `renameProp` through `createElement(C, { x })`;
  - `removeProp` on a component that reads `props.x`.
- **No `Lookup`s yet:** `usagesOf`, `declarationOf` and "renders" are plain functions, so they don't compose with `crawl()`/`join()` (jssg has no function-backed `lookup()`).
- **Not published:** nothing is on npm, and the package scope is still provisional.
- **No Linear issue or PR** for any of this.

## Decisions waiting on Dev

1. **Publish scope and name.** The options are `@codemod-models/react-18` (as on `main` now), `@jssg-models/…`, or a scope of your own. My pick: keep `@codemod-models/*` until the models move to framework communities.
2. **What `renameProp` does when it can't follow a prop** (a spread, a component passed as a value, `...rest`). It can throw, naming each place (the current default), or rename what it can (`{ unresolved: "leave" }`). My pick: keep throwing by default, since "everything strict" matches the rest of 2.1.
3. **Where jssg should fix the import gaps.** jssg could add a type-only option to `ensureImport` and a jssg-level `pruneImports`, or every model could keep its own `pruneImports`. My pick: add both to `codemod/ast-edit` in 2.1, because every model hits this.

## How to resume

```bash
# Engine CLI (jssg 2.1): codemod/codemod, branch engine/2.1 (draft PR #2533)
git clone -b engine/2.1 https://github.com/codemod/codemod ~/codemod
cd ~/codemod && pnpm install && cargo build -p codemod
(cd crates/cli/npm && node scripts/build.mjs)   # builds codemod/testing and the runtime

# Models
git clone https://github.com/devagrawal09/codemod-models ~/codemod-models
cd ~/codemod-models && pnpm install   # links codemod and the workspace packages
cd packages/react/18 && CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"
cd ../19 && CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"
cd ../18-to-19 && CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"
```

If `pnpm install` doesn't link `codemod` (it isn't on npm at 2.1 yet), symlink it by hand: `node_modules/codemod` → `~/codemod/crates/cli/npm`. For `18-to-19`, also link `node_modules/@codemod-models/react-18` and `react-19` → `../18` and `../19`. This is how the tests were run at handoff.

Tests run small codemods written inline through the real CLI (`tests/harness.ts`). Pass `{ workflow: true }` for edits that span files, because a callback test keeps only the file under test.

## Known issues and gaps

The full list is in `packages/react/*/GAPS.md`. The ones that matter most:

- **Spaces and commas:** ast-edit doesn't treat JSX attributes or a lone call argument as a list. `span()` in `write.ts` works around it by mutating `startPos`/`endPos` on an Edit from `node.replace()`, which keeps the hidden file tag.
- **Import overlaps:** `ensureImport` overlaps the removal of the same import. `pruneImports` works around it.
- **Cross-file references:** `symbols().references` returns the `import_specifier` node itself, can list the same name twice, and has no stable order under load. The model filters, dedupes and sorts by file, then position.
- **Missing kinds:** `findAll` on a kind the grammar lacks throws. `findKinds()` tries each kind and skips those that throw.
- **No language accessor:** SgRoot can't report its language, so `languageOf()` guesses from the file extension.

## Where everything lives

- **GitHub:** `devagrawal09/codemod-models`, `main`, under `packages/react/{18,19,18-to-19}`. A copy of this doc is at `docs/handoff/react-models-by-major.md` there. The original single-package version is on branch `archive/react-single-package`.
- **Bundle:** `/mnt/project-files/framework-models/react/react.bundle`, with a README beside it. It holds the original single package.
- **Shared conventions:** `/mnt/project-files/framework-models/CONVENTIONS.md`.
- **Task notes:** `/mnt/project-files/.task-notes/cmsg_01TSPGaAriSnWz4JvYSbfq2RFx1MN5LiGQnrvDGr9FxwHZ/working-notes.md`.
- **Local workspaces** (gone when the container is reclaimed):
  - `/home/user/models/react`: the original single package;
  - `/home/user/e21`: the engine/2.1 worktree;
  - `/home/user/target/debug/codemod`: the CLI build.
