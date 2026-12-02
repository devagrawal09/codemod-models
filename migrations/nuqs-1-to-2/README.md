# @codemod-models/nuqs-1-to-2

A jssg codemod package that moves an app from nuqs 1 to nuqs 2, plus the migrate helpers it is built from, so other workflows can compose them. It reads nuqs 1 code with [`@codemod-models/nuqs-1`](../nuqs-1) (`apiOf`, through import bindings) and writes nuqs 2 code with `codemod/ast-edit`.

```sh
codemod workflow run -w path/to/nuqs-1-to-2 --target path/to/app
```

`workflow.ts` runs both helpers over every `ts`, `tsx`, `js` and `jsx` file (skipping `node_modules`, `dist` and `build`) and commits their edits:

```ts
// Before (nuqs 1)
import { queryTypes } from "nuqs/parsers";
import { useQueryState } from "nuqs";
export const usePage = () => useQueryState("page", queryTypes.integer.withDefault(1));

// After (nuqs 2)
import { useQueryState, parseAsInteger } from "nuqs";
export const usePage = () => useQueryState("page", parseAsInteger.withDefault(1));
```

## Helpers

```ts
import { migrateParsersImport, migrateQueryTypes } from "@codemod-models/nuqs-1-to-2";

commitChanges([...migrateParsersImport(root), ...migrateQueryTypes(root)]);
```

Both return `CommitChange[]` and never commit.

| Helper | Does |
| --- | --- |
| `migrateQueryTypes(node)` | `queryTypes.integer` → `parseAsInteger` (imported from `nuqs`), for every `queryTypes` member under `node`; throws with the file and line on a member nuqs 2 has no parser for (`queryTypes.custom`) |
| `migrateParsersImport(node)` | Imports from `nuqs/parsers` move to `nuqs/server`, dropping the `queryTypes` specifier (and the whole import when it was the only one) |

```ts
// migrateQueryTypes
import { useQueryState, queryTypes } from "nuqs";
const [t] = useQueryState("t", queryTypes.array(queryTypes.string, "|"));
// →
import { useQueryState, queryTypes, parseAsArrayOf, parseAsString } from "nuqs";
const [t] = useQueryState("t", parseAsArrayOf(parseAsString, "|"));

// migrateParsersImport
import { queryTypes, parseAsInteger } from "nuqs/parsers";
// →
import { parseAsInteger } from "nuqs/server";
```

The helpers read with `nuqs({ checkVersion: false })` from `@codemod-models/nuqs-1`: the app's package.json may already declare nuqs 2 when the migration runs, and files outside any nuqs package are in scope too. Only nuqs 1's own exports match, so other files are left as they are.

## Limits

- `migrateQueryTypes` leaves `queryTypes` in an import from `nuqs` (`import { useQueryState, queryTypes, parseAsInteger } from "nuqs"`); remove it once nothing else uses it.
- The package.json bump and the `<NuqsAdapter>` that nuqs 2 needs are left to you: the adapter depends on the framework's root file.

## Development

```sh
CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"   # needs the engine/2.1 CLI
tsc -p tsconfig.json
codemod workflow validate -w workflow.ts
```
