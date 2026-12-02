# @codemod-models/better-auth-1

A JSSG model of [Better Auth](https://www.better-auth.com) 1: auth instances and their options,
clients, plugins on both sides, social providers, `auth.api.*` calls, client calls and hooks,
session reads, request and database hooks, plugin endpoints, access control and roles, and route
handlers. Plus edits that set options, add and remove plugins, rename calls, add permissions, and
move plugin imports to the packages they moved to during 1.x. Built only on public jssg APIs
(`codemod/ast-grep`, `codemod/ast-edit`, `codemod/files`, `codemod/deps`).

It covers Better Auth **1.x** (`better-auth`, `better-auth/*` and `@better-auth/*`). Specs run on
1.7.16, the version codemod-app pins; the minor matters only to `findMovedImports`. There is no
`better-auth-0`: 0.x was pre-release. The major is read from each package's manifest; another
major throws unless you pass `{ checkVersion: false }`.

APIs are recognized through their import binding (aliases, namespace imports, workspace barrels),
never by bare name, so a local `betterAuth` or `createAuthClient` is not Better Auth's.

## A codemod that uses it

[`examples/keep-current`](examples/keep-current) keeps a 1.x app current within 1.x: it moves
plugin imports to their own packages once the app's minor has them, declares those packages at
`better-auth`'s range, and renames `forgetPassword` to `requestPasswordReset`.

```sh
codemod run ./examples/keep-current
```

Before, on `better-auth@^1.7.0`:

```ts
// src/auth.ts
import { betterAuth } from "better-auth";
import { passkey } from "better-auth/plugins/passkey";
export const auth = betterAuth({ plugins: [passkey()] });
await auth.api.forgetPassword({ body: { email } });

// src/auth-client.ts
import { createAuthClient } from "better-auth/react";
import { passkeyClient, organizationClient } from "better-auth/client/plugins";
export const authClient = createAuthClient({ plugins: [passkeyClient(), organizationClient()] });
await authClient.forgetPassword({ email });
```

After:

```ts
// src/auth.ts
import { betterAuth } from "better-auth";
import { passkey } from "@better-auth/passkey";
export const auth = betterAuth({ plugins: [passkey()] });
await auth.api.requestPasswordReset({ body: { email } });

// src/auth-client.ts
import { createAuthClient } from "better-auth/react";
import { organizationClient } from "better-auth/client/plugins";
import { passkeyClient } from "@better-auth/passkey/client";
export const authClient = createAuthClient({ plugins: [passkeyClient(), organizationClient()] });
await authClient.requestPasswordReset({ email });
```

and `package.json` declares `"@better-auth/passkey": "^1.7.0"`.

## Using the model

Call `betterAuth()` inside a step (a function step or a `forEachFile` callback) and destructure
what you need.

```ts
const { findAuthInstances, pluginsOf, addPlugin } = betterAuth();
```

| Option | Meaning |
| --- | --- |
| `checkVersion` | `false` reads packages whose manifest declares another major. |

### Reading

Every finder takes a node (usually a file root) and returns plain records: `{ node, ... }`, with
node-valued fields ending in `Node`.

| Function | Returns |
| --- | --- |
| `projects`, `projectOf(node)` | Packages that declare `better-auth`: `{ dir, version, major, minor }`, deepest first. |
| `findAuthInstances(node)` | `betterAuth({...})` calls: `optionsNode`, `nameNode`, `databaseNode`, `adapter` (`drizzle`, `prisma`, `mongodb`, `memory`, `other`), `provider`. |
| `authInstanceOf(node)` | The instance an expression means, through consts across files and wrappers like `instrument(baseAuth)`. |
| `findAuthClients(node)`, `authClientOf(node)` | `createAuthClient({...})` calls: `framework` (`vanilla`, `react`, `vue`, `svelte`, `solid`, `lynx`), `baseURLNode`. |
| `findPlugins(node)`, `pluginsOf(owner)`, `pluginOf(owner, name)` | Plugins: `name`, `module`, `builtIn`, `side` (`server`, `client`), `ownerNode`, `optionsNode`. |
| `optionOf(owner, "session.cookieCache")` | The value node at a dotted option path, or null. |
| `findSocialProviders(node)` | `socialProviders` entries by id. |
| `findApiCalls(node)` | `auth.api.x(...)`: `endpoint`, `instanceNode`, `headersNode`, `bodyNode`, `queryNode`, `asResponse`. |
| `findClientCalls(node)` | `authClient.signIn.social(...)`, destructured `signIn.social(...)`, hooks like `useSession()`: `method`, `methodNode`, `clientNode`, `hook`. |
| `findSessionCalls(node)` | Session reads on either side. |
| `findRequestHooks(node)` | `hooks.before` / `hooks.after` with `createAuthMiddleware`: `timing`, `paths` (from `ctx.path ===`, `startsWith` as `"x*"`, `switch` cases). |
| `findDatabaseHooks(node)` | `databaseHooks.user.create.before` and friends: `model`, `operation`, `timing`. |
| `findEndpoints(node)` | `createAuthEndpoint(path, { method }, handler)` in plugins: `path`, `method`, `key`, `pluginId`, `requiresSession`. |
| `findAccessControls(node)`, `findRoles(node)` | `createAccessControl(statement)` and `ac.newRole({...})`: `resources`, `permissions`, `extends`. |
| `findHandlers(node)` | `toNextJsHandler`, `toNodeHandler`, `svelteKitHandler`, `toSolidStartHandler`, `auth.handler`. |
| `findMovedImports(node)` | Imports of plugins that moved to their own package by the file's 1.x minor. |
| `findRenamedCalls(node)` | Server and client calls to endpoints renamed during 1.x, with `to`. |

```ts
const [instance] = findAuthInstances(root);
instance.adapter; // "drizzle"
pluginsOf(instance).map((p) => p.name); // ["admin", "organization", "sso"]
findApiCalls(root).map((c) => c.endpoint); // ["getSession", "getActiveMember"]
```

### Writing

Edit helpers return `CommitChange[]` for `commitChanges`, and throw with `file:line` when the code
isn't shaped as they need.

| Function | Does |
| --- | --- |
| `setOption(owner, path, value)` | Sets a dotted option to `value` (code), creating objects on the way. |
| `removeOption(owner, path)` | Removes a dotted option; nothing when it isn't written. |
| `addPlugin(owner, { name, from, options? })` | Imports a plugin and appends it to `plugins` (or creates `plugins`). Throws when the owner already has it. |
| `removePlugin(plugin)` | Removes a plugin, and its import when nothing else uses it. |
| `renameApiCall(call, endpoint)` | `auth.api.a(...)` to `auth.api.b(...)`. |
| `renameClientCall(call, method)` | Renames the last segment. Throws for a destructured name. |
| `addPermission(role, resource, actions)` | Adds the missing actions to a role. |
| `addStatement(ac, resource, actions)` | Declares actions in an access control's statement. |
| `moveImports(moves)` | Moves imports to their new modules, keeping aliases and `type`. |

```ts
// Before
export const auth = betterAuth({ database, plugins: [admin()] });

commitChanges([
  ...setOption(instance, "session.cookieCache.maxAge", "300"),
  ...addPlugin(instance, { name: "organization", from: "better-auth/plugins", options: "{ teams: { enabled: true } }" }),
]);

// After
import { admin, organization } from "better-auth/plugins";
export const auth = betterAuth({
  database,
  plugins: [admin(), organization({ teams: { enabled: true } })],
  session: { cookieCache: { maxAge: 300 } },
});
```

```ts
// Before
const developer = ac.newRole({ project: ["read"] });

commitChanges(addPermission(findRoles(root).find((r) => r.name === "developer")!, "project", ["read", "update"]));

// After
const developer = ac.newRole({ project: ["read", "update"] });
```

## Moves within 1.x

| Export | From | To | Since |
| --- | --- | --- | --- |
| `passkey` | `better-auth/plugins/passkey` | `@better-auth/passkey` | 1.4 |
| `passkeyClient` | `better-auth/client/plugins` | `@better-auth/passkey/client` | 1.4 |
| `sso` | `better-auth/plugins/sso` | `@better-auth/sso` | 1.4 |
| `ssoClient` | `better-auth/client/plugins` | `@better-auth/sso/client` | 1.4 |
| `apiKey` | `better-auth/plugins` | `@better-auth/api-key` | 1.5 |
| `apiKeyClient` | `better-auth/client/plugins` | `@better-auth/api-key/client` | 1.5 |

`forgetPassword` became `requestPasswordReset` in 1.4. The `mcp` and `oidcProvider` plugins changed
their options in 1.7; that's not an import move, so the model doesn't rewrite it.

## Tests

```sh
CODEMOD_BINARY=/path/to/codemod npm test
npm run typecheck
```

Specs run real workflows through `codemod/testing`, one rule per test. On codemod-app (127 files
that mention auth, read in under a minute) the model finds the one drizzle/pg instance, the React client, all 15
plugins, every `auth.api` and client call, the request and database hooks, the desktop plugin's
endpoints, the three roles and five handlers. See [GAPS.md](GAPS.md) for what it can't do yet.
