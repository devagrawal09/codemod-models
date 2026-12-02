# Handoff: Better Auth models by major

Status as of Dec 2, 2026. This work is finished and pushed. Nothing is in progress or unpushed.

## Goal

Build a jssg framework model of Better Auth for the public monorepo
https://github.com/devagrawal09/codemod-models. Follow `/mnt/project-files/framework-models/CONVENTIONS.md`:

- one package per major, each knowing only its own major
- jssg public APIs only
- specs written as executable specs, one rule per test
- an example workflow and a GAPS.md
- coverage of what codemod-app uses: server config, plugins, client, and session and auth calls

## What's done

- **Repo and branch:** `devagrawal09/codemod-models`, `main`
- **Commit:** `2a9b819` "Add packages/better-auth/1: a Better Auth 1 model, and list it in the README", authored as Dev Agrawal, with no Claude attribution.
- **Package:** `@codemod-models/better-auth-1` at `packages/better-auth/1`
  (https://github.com/devagrawal09/codemod-models/tree/main/packages/better-auth/1)
- **Root README:** has a row for the package in the Models table.
- **Versions:** Better Auth 1.x, specs run on 1.7.16 (what codemod-app pins).
  - npm has only 1.x. 0.x was pre-release, so there's no `better-auth-0` and no migration package.
  - Latest is 1.7.29, and 1.8 is in beta.
- **Reading:**
  - server setup (`betterAuth()`) with its database adapter and provider
  - clients by framework
  - plugins on both sides
  - social providers
  - `auth.api.*` calls
  - client calls and hooks, including destructured `signIn.social`
  - session reads
  - request hooks with the paths they match
  - database hooks
  - `createAuthEndpoint` endpoints
  - access control and roles
  - route handlers
  - imports of plugins that moved during 1.x
  - calls to endpoints renamed during 1.x
- **Writing:**
  - `setOption` and `removeOption` (dotted paths)
  - `addPlugin` and `removePlugin` (with imports)
  - `renameApiCall` and `renameClientCall`
  - `addPermission` and `addStatement`
  - `moveImports`
- **Moves within 1.x:**
  - passkey and sso moved to `@better-auth/*` in 1.4.
  - apiKey moved to `@better-auth/api-key` in 1.5.
  - Each client counterpart moved to `/client`.
  - `forgetPassword` became `requestPasswordReset`.
- **Example workflow:** `examples/keep-current`, which moves those imports, declares the new packages, and renames the calls.
- **Specs:** 41, all passing, and typecheck is clean (src and tests).
- **Real run on codemod-app:** correct results in 53 s (down from about 15 min):
  - 1 drizzle/pg server setup and 1 React client
  - 15 plugins
  - every `auth.api` call and 17 client methods
  - 4 database hooks, 2 desktop endpoints, 3 roles and 5 handlers
  - no moves or renames needed on 1.7.16
- **CONVENTIONS.md:** I added two findings to `/mnt/project-files/framework-models/CONVENTIONS.md`, in the Tests section: node wrappers aren't stable for caching, and destructured exports aren't resolved.

## What's not done

- Plugin-level hooks (a plugin's own `hooks.before: [{ matcher, handler }]`) aren't read.
- `mcp` and `oidcProvider` changed their options in 1.7. That isn't modeled as a rewrite.
- A `better-auth-2` model and a `1-to-2` migration need to wait for 2.x to exist.
- `$Infer` type-only uses aren't read.

## Decisions waiting on Dev

None.

## How to resume

```sh
git clone https://github.com/devagrawal09/codemod-models && cd codemod-models
npm install                       # workspace root; installs codemod
# CLI under test: build codemod/codemod engine/2.1
#   (cd crates/cli/report-ui && pnpm run build) then cargo build -p codemod
#   then node crates/cli/npm/scripts/build.mjs if codemod/testing is missing
cd packages/better-auth/1
CODEMOD_BINARY=/path/to/codemod-2.1/target/debug/codemod npm test
npm run typecheck
codemod run ./examples/keep-current --target /path/to/app
```

Commit as Dev:

```sh
git -c user.name="Dev Agrawal" -c user.email="devagrawal09@gmail.com" commit
```

## Known issues and gaps

See `packages/better-auth/1/GAPS.md`. In short:

- **Destructured exports:** `definition` and `resolveExport` don't follow `export const { signIn } = authClient`. The workaround is `definitionOf` and `destructuredExport` in `src/syntax.ts`.
- **Wrappers:** `instrument(baseAuth)` is followed by guessing that a call returns its first argument. Making this exact needs a caller-walk callback rule.
- **Plugin context:** `ctx.context` inside a plugin isn't linked to the server it's installed on.
- **Caching:** `getRoot().root()` returns a new object on every call, so caches stored on nodes never hit. That was the 15-minute run. `perFile` in `src/syntax.ts` caches by file name and text instead.
- **Dependency edits:** `deps.add()` isn't a CommitChange, so the example calls it itself.
- **Imports:** `ensureImport()` writes its own quote style for a new import.

## Where things live

- **Code:** https://github.com/devagrawal09/codemod-models/tree/main/packages/better-auth/1. A copy of this doc is in it as `HANDOFF.md`.
- **Working notes:** `/mnt/project-files/.task-notes/cmsg_01TSPGaAriSnWz4JvYSbfq2R8dYa94dhxGzUAgePjfMCgv/working-notes.md`
- **Conventions:** `/mnt/project-files/framework-models/CONVENTIONS.md`
