# jssg gaps hit by the React 18 → 19 migration

Each line covers what the migration needed, the workaround, and what jssg would need. Gaps in reading React code and in pruning imports are in the two models' GAPS.md.

## Editing

- **`ensureImport` has no type-only form.** `migrateForwardRef` adds `import { Ref } from "react"`, which breaks under `verbatimModuleSyntax`. Workaround: none; `React.Ref` is used when the file already has a React namespace. Needed: `ensureImport(node, { from, name, type: true })`.
- **`ensureImport` edits overlap removals of the same import.** Merging `Ref` into `{ forwardRef }`, `use` beside `useContext`, or adding `createRoot` from react-dom/client after a react-dom import that goes away collides with removing the old import. Workaround: the React 19 model's `pruneImports(root, edits)` rewrites any React import another edit touched. Needed: `ensureImport` and `remove` that merge.
- **A migration writes the new major into files whose manifest still declares the old one.** The React 19 model would refuse them, so the migration creates it with `{ checkVersion: false }` and the version bump in package.json is left to the user. Needed: nothing in jssg strictly, but a workflow-level "this run moves react to ^19" would let the model check against the target version.

## Callback rules

- **forwardRef and HOCs.** `forwardRef(fn)` calls `fn` with props and a ref; `memo(forwardRef(fn))` defined in another file, or a forwardRef'd component passed to a HOC, can't be followed today, so `migrateForwardRef` only sees components whose wrapper call is in their own declaration.

## Against Dot's batch 5 fixtures

On Codemod 2.2.1, 3 of 26 cases succeed and match exactly, 18 succeed with different text, and 5 fail the workflow step. The specs run the existing workflow on React 18, without a manifest bump. Successful cases produce the same source on replay. Dot's `expected.*` is kept as-is; `current.*` records the differing successful results, not proposed fixes. Failed cases assert the specific error and that the input tree is unchanged.

| Fixture | Checked difference from Dot |
| --- | --- |
| `arrow-defaults` | Same defaults; removing the assignment also removes Dot's trailing blank line. |
| `competing-and-read-defaults` | Dot leaves the file alone successfully. The existing parameter default for `text` causes the workflow to fail. |
| `default-arguments` | Moves `title` to a parameter default even though `arguments[0]` will no longer contain the defaulted key. Dot leaves it alone. |
| `default-early-jsx` | Makes the default apply even to the JSX built before the original assignment. Dot leaves the assignment in place. |
| `default-render` | Uses `createRoot(...).render(...)` instead of temporaries and a missing-container guard. |
| `function-defaults` | Same defaults; drops the blank line left where the assignment was removed. |
| `keep-namespace-other-use` | Keeps the namespace import but uses an inline call instead of Dot's temporaries and guard. |
| `named-render-mixed-import` | Keeps the other named import but uses an inline call instead of Dot's temporaries and guard. |
| `namespace-render` | Both choose `createRoot2`; inline chaining evaluates the container and creates the root before `makeElement()`, unlike the original call and Dot's rewrite. |
| `nonliteral-defaults` | Moves `getGreeting()` into a parameter default, changing evaluation from once at assignment to whenever a render needs the default. Dot leaves it alone. |
| `ordinary-function-expression` | Same default; drops the blank line left where the assignment was removed. |
| `render-callback` | Dot leaves the call untouched successfully. The workflow fails with the diagnostic to move the callback into an effect. |
| `render-nullable-by-id` | Passes nullable `getElementById(...)` straight to `createRoot`; Dot narrows with a check. |
| `render-nullable-js-order` | Drops the null check and evaluates the container lookup before `makeElementWithEffects()`, reversing the original order. |
| `render-nullable-query-selector` | Passes the possibly null local directly to `createRoot`; Dot narrows with a check. |
| `render-optional` | Rewrites the optional call into an unconditional root render; Dot leaves it alone. |
| `render-repeated` | Creates two roots without proving the containers differ. Dot leaves both calls alone. |
| `render-unicode` | The edit fails syntax validation near `} from` and leaves the input untouched; Dot migrates the call. |
| `render-unmount` | Migrates only `render`, leaving `unmountComponentAtNode` and its import. Dot leaves both calls alone. |
| `render-value-used` | Rewrites a value-producing legacy call to `root.render`, which does not return the legacy instance. Dot leaves the assignment alone. |
| `render-with-new-api` | Reuses the `createRoot` import but creates another root for `maybeSameRoot` even though the existing root may own it. Dot leaves the old call alone. |
| `spread-and-undestructured-defaults` | Dot leaves the file alone successfully. The workflow fails because a defaults object spread is not a plain entry. |
| `whole-props-and-rest` | Dot leaves the file alone successfully. The workflow reports `title` as already in scope in `First` and fails before changing either component. |
