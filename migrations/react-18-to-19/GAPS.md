# jssg gaps hit by the React 18 → 19 migration

Each line covers what the migration needed, the workaround, and what jssg would need. Gaps in reading React code and in pruning imports are in the two models' GAPS.md.

## Editing

- **`ensureImport` has no type-only form.** `migrateForwardRef` adds `import { Ref } from "react"`, which breaks under `verbatimModuleSyntax`. Workaround: none; `React.Ref` is used when the file already has a React namespace. Needed: `ensureImport(node, { from, name, type: true })`.
- **`ensureImport` edits overlap removals of the same import.** Merging `Ref` into `{ forwardRef }`, `use` beside `useContext`, or adding `createRoot` from react-dom/client after a react-dom import that goes away collides with removing the old import. Workaround: the React 19 model's `pruneImports(root, edits)` rewrites any React import another edit touched. Needed: `ensureImport` and `remove` that merge.
- **A migration writes the new major into files whose manifest still declares the old one.** The React 19 model would refuse them, so the migration creates it with `{ checkVersion: false }` and the version bump in package.json is left to the user. Needed: nothing in jssg strictly, but a workflow-level "this run moves react to ^19" would let the model check against the target version.

## Callback rules

- **forwardRef and HOCs.** `forwardRef(fn)` calls `fn` with props and a ref; `memo(forwardRef(fn))` defined in another file, or a forwardRef'd component passed to a HOC, can't be followed today, so `migrateForwardRef` only sees components whose wrapper call is in their own declaration.
