# @codemod-models/zod-3-to-4

A jssg codemod package that moves an app from Zod 3 to Zod 4, plus the migrate helpers it is built from, so other workflows can compose them. It reads Zod 3 code with [`@codemod-models/zod-3`](../3) (through import bindings), writes Zod 4 code with `codemod/ast-edit`, and then moves the result off Zod 4's deprecated APIs with [`@codemod-models/zod-4`](../4).

```sh
codemod workflow run -w path/to/zod-3-to-4 --target path/to/app
```

`workflow.ts` finds every package whose zod serves Zod 3 from `zod`, then:

1. **Rewrite Zod 3 APIs:** runs `migrateFile` over that package's `ts`, `tsx`, `js` and `jsx` files (skipping `node_modules`, `dist`, `build` and `.next`, and files that belong to a nested package on another major).
2. **Move off Zod 4's deprecated APIs:** commits `replaceDeprecated` from the Zod 4 model (`.strict()` → `z.strictObject`, `message` → `error`, `z.string().email()` → `z.email()`...).
3. **Bump zod to ^4.0.0** in those packages.

It returns `{ packages, leftForYou }`, where `leftForYou` lists what a person still has to do, as `file:line: api: reason`.

```ts
// Before (Zod 3)
import { z } from "zod";
export const User = z.object({
  id: z.string().uuid(),
  name: z.string({ required_error: "Name is required" }).min(2, { message: "Too short" }),
  tags: z.record(z.string()),
}).strict();
export const check = (input: unknown) => {
  const result = User.safeParse(input);
  return result.success ? null : result.error.flatten();
};

// After (Zod 4)
import { z } from "zod";
export const User = z.strictObject({
  id: z.guid(),
  name: z.string({ error: (issue) => issue.input === undefined ? "Name is required" : undefined }).min(2, { error: "Too short" }),
  tags: z.record(z.string(), z.string()),
});
export const check = (input: unknown) => {
  const result = User.safeParse(input);
  return result.success ? null : z.flattenError(result.error);
};
```

## Helpers

```ts
import { findManualSteps, migrateFile } from "@codemod-models/zod-3-to-4";

const left = findManualSteps(root);
commitChanges(migrateFile(root, { uuid: "guid" }));
```

Every helper returns `CommitChange[]` and never commits. Edits inside code another edit moves land in its new place, so commit a file's edits together.

| Helper | Does |
| --- | --- |
| `migrateFile(node, options?)` | All the helpers below, each edit once |
| `migrateImports(node, { to? })` | `zod/v3` imports move to `zod`; with `to: "zod/v4"`, `zod` and `zod/v3` move to `zod/v4` (to migrate file by file on zod 3.25) |
| `migrateErrorParams(node)` | `required_error`/`invalid_type_error` → one `error` function; `errorMap` → `error`; `z.setErrorMap(fn)` → `z.config({ customError })`; a refine's params function → `{ error }` |
| `migrateErrorMembers(node)` | On ZodErrors: `.errors` → `.issues`, `.formErrors` → `z.flattenError(e)`, `.isEmpty` → `.issues.length === 0` |
| `migrateIssueCodes(node)` | Renamed issue codes (`invalid_string` → `invalid_format`, `invalid_enum_value` → `invalid_value`...), in `ZodIssueCode.X` and in strings compared with a code |
| `migrateSchemas(node, { uuid? })` | Schema APIs whose behaviour changed (below) |
| `migrateTypes(node)` | `ZodTypeAny` → `ZodType`, `z.TypeOf` → `z.infer`, `SafeParseResult` → `ZodSafeParseResult`...; drops `ZodType`'s Def type argument |
| `findManualSteps(node)` | What none of them can move, each with its node, API and reason |

`migrateSchemas` keeps behaviour where Zod 4 changed it:

```ts
z.string().transform(trim).default("x")        // → .prefault("x"): Zod 3 parsed the default, Zod 4 returns it as is
z.record(z.number())                           // → z.record(z.string(), z.number())
z.record(z.enum(["a", "b"]), z.number())       // → z.partialRecord(...): Zod 4's z.record requires every key
z.string().ip()                                // → z.union([z.ipv4(), z.ipv6()])
z.number().safe()                              // → .min(Number.MIN_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER)
z.function().args(z.string()).returns(z.number()) // → z.function({ input: [z.string()], output: z.number() })
ctx.addIssue({ code: "custom", fatal: true })  // → continue: false
z.ostring()                                    // → z.string().optional()
```

### Options

| Option | Default | |
| --- | --- | --- |
| `to` | `"zod"` | Where migrated code imports Zod from: `"zod"` for zod 4.x, `"zod/v4"` on zod 3.25 |
| `uuid` | `"guid"` | Zod 4's `.uuid()` only accepts RFC 9562 UUIDs, so `.uuid()` becomes `.guid()`, which accepts what Zod 3 did. `"uuid"` keeps `.uuid()` |

The helpers read with `zod({ checkVersion: false })` from `@codemod-models/zod-3`: package.json may already declare zod 4 when they run. Only Zod 3's own exports match, so other code is left as it is.

## Limits

`findManualSteps` lists, and the workflow returns in `leftForYou`:

- `.deepPartial()`, `ctx.path` in refinements, `._def` reads, and the removed types (`ZodEffects`, `ZodTypeDef`, `ZodFirstPartyTypeKind`, `ZodBranded`, `ZodPipeline`, `ZodErrorMap`, `RefinementCtx`).
- `.ip()`/`.cidr()` not called directly on `z.string()`, `.safe()` with a message, and `z.function()` used as an object field (Zod 4 functions aren't schemas).
- An `errorMap`, `z.setErrorMap()` or refine params function that isn't an arrow returning only `{ message }`, and the issue codes Zod 4 removed (`invalid_arguments`, `invalid_return_type`, `invalid_intersection_types`, `not_finite`).
- `z.TypeOf` imported by name, and `ZodObject` with more than the shape as type arguments.

Not rewritten, and not listed: `z.number()` rejecting `Infinity` in Zod 4, `.nonempty()` on arrays inferring `T[]` instead of `[T, ...T[]]`, and `unknown`/`any` object fields becoming optional in inferred types. Check these with `tsc` and your tests.

## Development

```sh
CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"   # needs the engine/2.1 CLI
tsc -p tsconfig.json
codemod workflow validate -w workflow.ts
```
