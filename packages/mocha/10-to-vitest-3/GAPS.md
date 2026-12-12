# Gaps in mocha-10-to-vitest-3

## Against Dot's mocha-chai-to-vitest

All 16 transform fixtures produce Dot's files exactly, twice over, and so do the test files of all 4
workflow fixtures. Import order needed no deviation: the `vitest` import lists names in the order the
file first uses them, as Dot's does, and goes where Dot's goes (in place of the first legacy import
when that is the file's first statement, else before the first statement, through vitest-3's
`importText` and `ensureImports`). The differences are on purpose:

- **package.json swaps Mocha, Chai and Sinon for Vitest** (`live-parity`, `mocha-globals`). Dot's codemod never edits package.json; this workflow removes `mocha` (and `chai`, `sinon` when no file in the package still imports them) with their `@types/*`, adds `vitest`, and runs `vitest run` in scripts, for packages where nothing was left. The specs check those package.json files against the swapped versions, compared as JSON.
- **A `vitest.config.mjs` with Mocha's spec as `include`** (`mocha-globals`): its test is `test/list.js`, which Vitest's default `include` doesn't find; Dot's README tells you to set `test.include` by hand. The spec comes from `.mocharc`, else the script's arguments (`mocha test/` gives `test/*.{js,cjs,mjs}`), else Mocha's default.
- **Bindings are resolved, not matched by name.** A parameter or local that shadows `expect`, `it` or a stub isn't the library's and is left alone. Dot matches names as text: a parameter named `expect` reads as Chai's, and since `expect.anything` isn't an assertion, the file gets a TODO (spec: `extra.test.ts`, "a parameter named expect isn't Chai's").
- **`this` is the Mocha context only where Mocha binds it**: in a `function` callback, and arrows inside it. Dot flags any `this` under a test callback, including one in a nested method or function, and an arrow callback's `this` (spec: "`this` in a nested function isn't the Mocha context").
- **`xit`, `xdescribe`, `xcontext`, `xspecify` anywhere** keep the file on Mocha ("Review alternate test interfaces or a mixed runner."). Dot flags `xit` and `xdescribe` only as top-level statements, and would leave a nested `xit` in a Vitest file (spec: "xit and friends keep the file on Mocha").
- **Versions are checked per project**: a file in a package declaring another Mocha major, or using Chai or Sinon declared on another major, is reported and left alone. Dot doesn't check versions.

## Not moved (as with Dot)

Everything the README's "Left for you" column lists: `.only`, `done` callbacks and the Mocha context,
Chai's `assert` and `should` styles and plugins, Sinon spies, fakes, sandboxes and call history.
Vitest has a match for most of them (`it.only`, `vi.spyOn`, `toHaveBeenCalled`); moving them is the
next step, and the models already read them (`TestCall.context`, `Assertion.style`, `DoubleUse.category`).

## jssg

The model gaps in [../10/GAPS.md](../10/GAPS.md), [../../chai/4/GAPS.md](../../chai/4/GAPS.md),
[../../sinon/19/GAPS.md](../../sinon/19/GAPS.md) and [../../vitest/3/GAPS.md](../../vitest/3/GAPS.md) apply,
and those in [../../jest/29-to-vitest-3/GAPS.md](../../jest/29-to-vitest-3/GAPS.md) (a one-item import list,
values out of a step).

- **A removed legacy import leaves a blank line.** One that isn't replaced by the `vitest` import is replaced with an empty string, which keeps its line break, as Dot's output does (`require-member`, `live-parity`).
