# Gaps in js-modules-cjs-to-esm

**Fixtures.** All of Dot's commonjs-to-esm (batch 5) fixtures match byte for byte, and a second run changes
nothing: 22 transform fixtures, 9 caller audit fixtures (flagging alone and the whole workflow), 1 workflow
fixture. None is deliberately different.

## Deliberate differences (no Dot fixture covers them)

Each has a spec in `tests/workflow.test.ts`.

- **`__filename` moves too.** Dot leaves any file that names `__filename`; this declares it from
  `import.meta.url` next to `__dirname` (`fileMetaShim`).
- **`this` blocks the move only where ESM changes it.** Dot leaves any file with `this` anywhere. This leaves
  files with `this` at the top level (`module.exports` in CommonJS, `undefined` in ESM) or in a plain function
  of a sloppy-mode file (ESM is strict); `this` in classes, and in functions of a `"use strict"` file, moves.
- **`__dirname` reads in any position.** Dot moves `__dirname` only under a fixed list of parents (call
  arguments, member objects, declarations...); this moves every unshadowed read and still leaves writes,
  declarations and parameters named `__dirname` (`shadowed-dirname`).
- **`exports["name"] = v`** with a bindable string key moves like `exports.name = v`; Dot leaves the file.
- **`"type": "module"`** is set where every `.js` file moved and nothing was flagged (see README); Dot never
  edits package.json.

## Options left off, to match Dot's fixtures

- **Extensionless and directory requires.** The model resolves them (`esmSpecifier`: `./lib` to
  `./lib/index.js`), but `extensionless-relative`, `existing-esm-target`, `json-extension-precedence` and
  `unresolved-and-non-relative` pin them as left.
- **JSON requires.** `importText` writes `import data from "./data.json" with { type: "json" };`, but
  `json-asset` pins them as left.
- **`import.meta.dirname`.** Where the target's Node is 20.11 or later (`nodeTargetBelow(path, [20, 11, 0])`
  finds nothing and the target declares a version), `importMetaFor` could replace the shim;
  `dirname-and-directive` pins the shim, and a target with no declared version proves nothing.
- **Callers that would move themselves are flagged.** Like Dot, a file that requires a moving file is
  flagged and left, even when it could move in the same run (`multiple-callers` pins this). That also keeps
  `"type": "module"` off any package whose files require each other; moving a caller and its targets together
  is the obvious next step.
- **Named imports for destructuring** (`importText(call, { style: "named" })`) need the target to be ESM or
  its names statically detectable; Dot's module-object form works for every CommonJS module.

## Engine

- **`.js` parses as TSX**, not plain JavaScript (Dot's `language: javascript`). TSX reads `<T>x` as JSX and
  doesn't take a few sloppy-mode forms; such files have `ERROR` nodes and are left (`syntax-error`).
- **Edits are node edits** (`statement.replace`, `insertBefore`), as `commitChanges` needs; Dot used
  `program.commitEdits`.
- **Not ported:** Dot's `scripts/test-workflow.sh` (its runs are `tests/audit.test.ts` through
  `codemod/testing` now).
- **Config files.** Like Dot, a `.js` config that its tool loads with `require` (a legacy `.eslintrc.js`)
  moves if it is simple; nothing here knows which tools those are.
