# jssg gaps hit by the Better Auth 1 model

Found while building on codemod engine/2.1 (Dec 2). Each item says what the model does today.

## Resolution

- **`definition` and `resolveExport` don't follow destructured exports.** For
  `export const { signIn, signOut } = authClient` in one file and `import { signIn } from "./auth-client"`
  in another, `definition` stops at the local `import_specifier` and
  `resolveExport(specifier, "signIn")` returns null. The model falls back to the file's import
  edges (`symbols().imports`) and scans the target for `export const { ... } = x` itself
  (`destructuredExport` in `src/syntax.ts`). Every model that reads a client or store exported by
  destructuring will need the same.
- **Inferred client types.** `typeof authClient.$Infer.Session` and `auth.$Infer` aren't read; a
  codemod that renames a session field can't find type-only uses through them without types.

## Callback rules and entry-point parameters

Places where declared callback rules or return-value models (the caller-walk proposal) would
replace hand-written resolution:

- **Wrappers are followed through their first argument, by guess.** codemod-app exports
  `auth = instrument(baseAuth) as typeof baseAuth`. `authInstanceOf` treats any call whose first
  argument resolves to an instance as that instance (6 levels deep). That's right for
  instrumentation and memoizing wrappers and wrong for a function that builds something else from
  an instance. A callback rule "`instrument` returns its argument" (the caller-walk proposal) would
  make it exact.
- **Plugin context isn't followed.** Inside a plugin, `ctx.context.adapter`, `ctx.context.session`
  and `ctx.context.internalAdapter` come from the instance the plugin is installed on. The model
  records `createAuthEndpoint` handlers but can't link `ctx.context` to that instance. A callback
  rule "an endpoint handler's first parameter is the installing instance's context" plus a caller
  walk would.

## Speed

- **Node wrappers aren't stable, so a cache on a node never hits.** `node.getRoot().root()` returns
  a new object each call (`a.getRoot().root() !== a.getRoot().root()`, and a property set on one
  is gone on the next). The first version cached each file's imports on the root; every call
  re-scanned the file instead, and reading codemod-app took about 15 minutes. `perFile` in
  `src/syntax.ts` caches by file name, checked against the file's text, and the same read takes
  53 seconds with identical results. A stable root (or a per-file cache in jssg) would let every
  model drop this.
- **`symbols().definition` per identifier.** The model resolves each imported name once per file
  and skips names no import binds. A batch lookup ("definitions of every identifier named X in
  this file") would make that unnecessary.

## Reading

- **Plugin-level hooks aren't modeled.** A plugin's own `hooks: { before: [{ matcher, handler }] }`
  is skipped; only the instance's `hooks.before` / `hooks.after` are read.
- **Spreads in statements and roles.** `createAccessControl({ ...defaultStatements, project: [...] })`
  records `project` and keeps the spread as text in `extends`; it doesn't open `defaultStatements`
  from the plugin's package.
- **Dynamic paths in request hooks.** `paths` covers `ctx.path === "/x"`, `startsWith` and `switch`
  cases; a path from a constant array or a regex is left out.

## Edits

- **Dependency edits aren't `CommitChange`s.** `deps.add()` applies when the step ends, so
  `moveImports` can't return the `package.json` change with the import change. The example workflow
  calls `deps.add` itself, once per package.
- **`ensureImport()` writes a new import with its own quote style and a semicolon.** `addPlugin`
  leaves it; a formatter fixes it.
- **Renaming a destructured client method.** `const { forgetPassword } = authClient` then
  `forgetPassword(...)`: renaming needs the destructuring and every use changed together
  (`{ requestPasswordReset: forgetPassword }` or a full rename). jssg has no "rename this binding
  everywhere" edit, so `renameClientCall` throws and names the destructuring.
