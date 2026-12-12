# Gaps in jest-29-to-vitest-3

## Against Dot's jest-to-vitest

The 14 transform fixtures and the 8 workflow fixtures run twice over. The differences from
Dot's expected output are on purpose:

- **package.json swaps Jest for Vitest** (`runtime-parity`, `typed-config-with-global`). Dot's codemod never edits package.json; this workflow removes Jest's packages, adds `vitest` (and `@vitest/coverage-v8` for v8 coverage) and runs `vitest run` in scripts, for packages where nothing was left. The specs check those two package.json files against the swapped versions, compared as JSON: the deps writer also ends the file with a newline Dot's fixtures don't have.
- **A local `jest` isn't Jest's.** Dot flags a test file whose `jest` is a local object ("shadowed bindings"); the model resolves the binding, so the file is left alone with no TODO.
- **JSON configs and package.json `"jest"`** are listed in the run's `leftForYou` instead of a `console.warn`; neither file changes, as with Dot.
- **Another Jest major** (package.json declares `jest` 27, say) is left alone and reported; Dot doesn't check versions.
- **Vitest config defaults** keep Jest's test discovery, hook order and hook timeout. The workflow fixtures expect those settings in addition to Dot's migrated options.

## jssg

The model gaps in [../29/GAPS.md](../29/GAPS.md) and [../../vitest/3/GAPS.md](../../vitest/3/GAPS.md) apply.

- **`insertBefore` on the only specifier of an import** (`import { test } from "x"`) makes a syntax error ("unexpected `vi`"); with two or more it inserts `vi, ` as a list item. Workaround: the Vitest model's `ensureImports` replaces the first specifier with `vi, test`. jssg: a one-item list is still a list.
- **An insert and replacement at the same byte conflict.** A file starting with `jest.spyOn(...)` gets the import and the first `vi` in one edit.
- **A step's callback can't add to values outside it.** The deps step returns what it left for you, and the workflow merges it. jssg: say so in `step()`'s docs.
- **A fixture directory named `*.test.ts` is picked up by `node --test "tests/**/*.test.ts"`** (Dot's fixtures hold `behavior.test.ts`). Workaround: this package's test script runs `tests/*.test.ts`, and `tests/tsconfig.json` excludes the fixtures.
