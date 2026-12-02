# @codemod-models/zod-4

A [Zod](https://zod.dev) 4 model for jssg codemods, classic and Mini. It reads an app's Zod 4 code as static data (schema chains, object shapes, refinements and checks, custom errors and error config, inferred types, issue codes, ZodError handling, codec parses) and writes the moves Zod 4 itself asks for: imports from the root `zod`/`zod/mini` modules, and off the APIs it deprecates.

It is built on jssg's public APIs (`codemod/ast-grep`, `codemod/ast-edit`, `codemod/workflow`, `codemod/deps`), knows only Zod 4, and recognizes Zod through its import binding (`import { z }`, `import * as z from "zod/mini"`, `import z`, `import { email as mail }`, `require`, workspace barrels), never by bare name. Because it reads `codemod/deps` for the version, call it inside a workflow step.

```ts
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { zod } from "@codemod-models/zod-4";

export default async () => {
  await step("Tidy Zod 4 code", forEachFile("src/**/*.{ts,tsx}", (file) => {
    const root = parse(file).root();
    const { useRootImport, replaceDeprecated, findDeprecated } = zod();
    const left = findDeprecated(root).filter((d) => !d.fixable).map((d) => `${d.api}: ${d.reason}`);
    commitChanges([...useRootImport(root), ...replaceDeprecated(root)]);
    return left;
  }));
};
```

```ts
// Before
import { z } from "zod/v4";
export const User = z.object({ email: z.string().email({ message: "Not an email" }) }).strict();
export const Admin = User.passthrough();

// After
import { z } from "zod";
export const User = z.strictObject({ email: z.email({ error: "Not an email" }) });
export const Admin = User.passthrough();

// Returned
[".passthrough(): it isn't called directly on a z.object() call"]
```

[`examples/zod-4.ts`](examples/zod-4.ts) is the workflow above; `tests/example.test.ts` runs it.

## Shape

- `zod({ checkVersion? })` is called inside a step. Each helper checks the file it is given: the nearest package.json at or above it that declares `zod` decides which modules serve Zod 4 (the lockfile's installed version, or the range's minimum when the manifest has moved past it). On 4.x that is `zod`, `zod/mini` and the `zod/v4`, `zod/v4/mini`, `zod/v4-mini` and `zod/v4/core` subpaths; from 3.25 only the subpaths, and other imports in the file are ignored. An earlier package, or no zod declaration, throws with the file's path. `checkVersion: false` reads every module that serves Zod 4. Unknown options throw.
- **Read helpers** return plain records `{ node, ...fields }`; node-valued fields end in `Node`.
- **Write helpers** return `CommitChange[]` and never commit. Rewrites compose: a deprecated call inside another one that moves (`z.object({ id: z.string().uuid() }).strict()`) is rewritten in its new place.

## Read

| Helper | Returns |
| --- | --- |
| `findSchemas(node)` | Every schema chain once, nested ones included, in source order: `type` (`string`, `email`, `iso.datetime`, `coerce.number`, `strictObject`, Mini's `extend`...), `factoryNode`, `calleeNode`, `argumentNodes`, `methods`, `baseNode`, `innerNode` (what a wrapper or Mini object function takes), `mini`, `optional`, `nullable` |
| `schemaOf(expr)` / `isSchema(expr)` | The schema an expression or name is, or null |
| `shapeOf(schema)` | An object schema's `fields` through `extend`, `safeExtend`, `merge`, `pick`, `omit`, Mini's `z.extend`/`z.pick`/`z.omit`... and `...Other.shape`; `exact: false` when a spread can't be read |
| `findMethodCalls(node, names?)` | Method calls on schemas and names holding them |
| `findParses(node)` | Parses and a codec's `decode`/`encode` forms: `method`, `inputNode`, `safe`, `async`, `direction` (`parse`, `decode`, `encode`) |
| `findRefinements(node)` | `refine`, `superRefine`, `check`, `overwrite`, `transform`, `z.preprocess`, and Mini's `.check(z.refine(...), z.overwrite(...))`: `kind`, `fnNode`, `paramsNode`, `schemaNode`, `async` |
| `findErrorCustomizations(node)` | `error` (a string, a function of the issue, or a string argument with `shorthand: true`), the deprecated `message`, Mini's check functions (`z.minLength(2, "Too short")`), parse params, and `z.config(...)`'s `customError` (`globalError`), `localeError` and locales: `owner`, `valueNode`, `callNode`, `message` |
| `findErrorUses(node)` / `isZodError(expr)` | ZodError members (`issues`, `format`, `flatten`, `addIssue`, `addIssues`, `message`) and calls of `z.treeifyError`, `z.flattenError`, `z.formatError`, `z.prettifyError`: `member`, `errorNode`, `called`, `via` (`member`/`function`) |
| `findIssueCodes(node)` | Issue codes compared with (or `case`d against) a `.code`, and the deprecated `z.ZodIssueCode.x`: `code`, `literal` |
| `findInferredTypes(node)` / `findTypeReferences(node)` | `z.infer`, `z.input`, `z.output` with the schema they infer from, and types naming a Zod export |
| `apiOf(expr)` / `staticValue(expr)` | The Zod export an expression or type refers to, and any literal value |

## Write

| Helper | Does |
| --- | --- |
| `useRootImport(node)` | `zod/v4` → `zod`, and `zod/v4/mini`/`zod/v4-mini` → `zod/mini`, in `import`, `export ... from`, `require()` and `import()`; `zod/v4/core` stays. Throws on a package that serves Zod 4 only under the subpaths |
| `findDeprecated(node)` | Every deprecated use: `api`, `replacement`, `fixable`, and `reason` when it isn't |
| `replaceDeprecated(node)` | Rewrites the fixable ones (below) |

```ts
z.string({ message: "Bad" })                 → z.string({ error: "Bad" })
z.object({...}).strict()                     → z.strictObject({...})
z.object({...}).passthrough()                → z.looseObject({...})
z.object({...}).strip()                      → z.object({...})
A.merge(B)                                   → A.extend(B.shape)
z.string().email({ error: "Bad" })           → z.email({ error: "Bad" })        // and every format
z.string().datetime({ offset: true })        → z.iso.datetime({ offset: true }) // date, time, duration
z.nativeEnum(Role)                           → z.enum(Role)
Name.isOptional() / Name.isNullable()        → Name.safeParse(undefined).success / Name.safeParse(null).success
result.error.format() / .flatten()           → z.formatError(result.error) / z.flattenError(result.error)
z.ZodIssueCode.invalid_format                → "invalid_format"
```

Left for a person, with the reason: `.strict()`/`.passthrough()`/`.strip()` on a name or after other methods (a named schema may carry refinements a rebuilt object would drop), a format method after other checks (`z.string().trim().email()`: `trim` would run after the format check), `z.coerce.string().email()`, both `message` and `error` set, `.format(mapper)`, `error?.flatten()`, `.superRefine()` (its `ctx.addIssue` calls) and `z.promise()`.

## Limits

- Mini code is read but not rewritten: Mini never had the deprecated methods.
- `vi.mock("zod/v4")` and other module names in plain strings are not moved by `useRootImport`.

## Development

```sh
CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"   # needs the engine/2.1 CLI
tsc -p tsconfig.json
```
