# @codemod-models/zod-3

A [Zod](https://zod.dev) 3 model for jssg codemods. It reads an app's Zod 3 code as static data: every schema chain with its factory and methods, object shapes (through `extend`, `merge`, `pick`, `omit` and `.shape` spreads), refinements and transforms, custom error messages and error maps, inferred types, type references, issue codes, and the places code reads a `ZodError`.

It is built on jssg's public APIs (`codemod/ast-grep`, `codemod/workflow`, `codemod/deps`), knows only Zod 3, and recognizes Zod through its import binding (`import { z }`, `import { z as zod }`, `import * as z`, `import z`, `import { string as text }`, `require`, workspace barrels), never by bare name. Because it reads `codemod/deps` for the version, call it inside a workflow step.

```ts
import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { zod } from "@codemod-models/zod-3";

export default async () => {
  await step("List Zod error messages", forEachFile("src/**/*.{ts,tsx}", (file) => {
    const root = parse(file).root();
    const { findErrorCustomizations } = zod();
    return findErrorCustomizations(root).map((c) => [c.kind, c.owner, c.message]);
  }));
};
```

```ts
// In
export const User = z.object({
  name: z.string({ required_error: "Name is required" }).min(2, "Too short"),
  email: z.string().email({ message: "Not an email" }),
}, { errorMap: () => ({ message: "Invalid user" }) });

// Read as
[["required_error", "string", "Name is required"], ["message", "min", "Too short"],
 ["message", "email", "Not an email"], ["errorMap", "object", null]]
```

[`examples/zod-3.ts`](examples/zod-3.ts) is the workflow above; `tests/example.test.ts` runs it.

```ts
// In
const Base = z.object({ id: z.string(), secret: z.string() });
const User = Base.extend({ age: z.number().int().optional() }).omit({ secret: true });

// shapeOf(schemaOf(<User>)).fields
[{ key: "id", schema: { type: "string", methods: [] } }, { key: "age", schema: { type: "number", methods: ["int", "optional"], optional: true } }]
```

## Shape

- `zod({ checkVersion? })` is called inside a step. Each helper checks the file it is given: the nearest package.json at or above it that declares `zod` decides which modules serve Zod 3 (the lockfile's installed version, or the range's minimum when the manifest has moved past it). On 3.x that is `zod` (plus `zod/v3` from 3.25); on later packages only `zod/v3` is read and the rest of the file is ignored. A package on 2.x or earlier, or no zod declaration, throws with the file's path. `checkVersion: false` reads every module that has served Zod 3. Unknown options throw.
- **Read helpers** return plain records `{ node, ...fields }`; node-valued fields end in `Node`.
- **Static where written.** Names holding schemas resolve through `const`s and imports across files; messages and keys are read through `const`s. Anything computed is left as a node (`message: null`, `shape.exact: false`).

## Read

| Helper | Returns |
| --- | --- |
| `findSchemas(node)` | Every schema chain once, nested ones included, in source order: `type` (`string`, `object`, `coerce.number`...), `factoryNode`, `calleeNode`, `argumentNodes`, `methods` (`{ name, node, nameNode, argumentNodes }` in call order), `baseNode` (the name a chain continues, `User.extend(...)`), `innerNode` (what `z.optional(X)`/`z.lazy(() => X)` wrap), `optional`, `nullable` |
| `schemaOf(expr)` / `isSchema(expr)` | The schema an expression or name is, or null |
| `shapeOf(schema)` | An object schema's `fields` (`{ key, keyNode, valueNode, schema }`) through `extend`, `merge`, `pick`, `omit` and `...Other.shape`; `exact: false` when a spread can't be read |
| `findMethodCalls(node, names?)` | Method calls on schemas and names holding them: `name`, `receiverNode`, `argumentNodes`, `schema` |
| `findParses(node)` | `parse`/`safeParse`/`parseAsync`/`safeParseAsync`/`spa`: `method`, `inputNode`, `safe`, `async`, `schema` |
| `findRefinements(node)` | `refine`, `superRefine`, `transform` and `z.preprocess`: `kind`, `fnNode`, `paramsNode`, `schemaNode`, `async` |
| `findErrorCustomizations(node)` | `message` (a `message` key or a string argument, `shorthand: true`), `required_error`, `invalid_type_error`, `errorMap` (factory or parse params), `paramsFunction` (`refine(fn, (val) => ({ ... }))`) and `globalErrorMap` (`z.setErrorMap`): `owner`, `valueNode`, `callNode`, `message` |
| `findErrorUses(node)` / `isZodError(expr)` | Members read on a ZodError (`issues`, `errors`, `format`, `flatten`, `formErrors`, `addIssue`, `addIssues`, `message`, `isEmpty`): `member`, `errorNode`, `called`. A value is a ZodError when it is a safe parse's `.error` (directly, through a variable or destructured), narrowed by `instanceof ZodError`, typed `ZodError`, or `new ZodError(...)` |
| `findIssueCodes(node)` | `ZodIssueCode.x` members and strings compared with (or `case`d against) a `.code`: `code`, `literal` |
| `findInferredTypes(node)` | `z.infer`, `z.TypeOf` (as `infer`), `z.input`, `z.output`: `kind`, `argumentNode`, `schemaNameNode`, `schema` |
| `findTypeReferences(node)` | Types naming a Zod export (`z.ZodTypeAny`, `ZodError`, `z.ZodType<O, D, I>`): `name`, `nameNode`, `typeArgumentNodes` |
| `apiOf(expr)` / `staticValue(expr)` | The Zod export an expression or type refers to (`{ module, name }`, `name: "*"` for the namespace), and any literal value |

## Limits

- A ZodError reached any other way (a function's return value, a `catch` without `instanceof`) isn't recognized: that needs types.
- Shapes built by functions (`Object.fromEntries`, a helper returning an object) are not exact.
- There are no write helpers: everything Zod 3 deprecates is removed in its successor, so the moves live in the migration.

## Development

```sh
CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"   # needs the engine/2.1 CLI
tsc -p tsconfig.json
```
