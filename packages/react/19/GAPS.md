# jssg gaps hit by the React 19 model

Each line covers what the model needed, the workaround, and what jssg would need.

## Editing

- **JSX attributes aren't a list for ast-edit.** `insertAfter(attr, …)` puts the new attribute on its own line, and `remove(attr)` leaves a double space. Workaround: a span edit starting from `node.replace()`, widened over the whitespace (`span()` in `src/write.ts`). Needed: list-aware insert and remove for `jsx_attribute`.
- **A lone call argument isn't a list.** `insertAfter(callback, "[id]")` on `useEffect(fn)` gives `useEffect(fn\n[id])` with no comma, and `replace(fn, code("$CB, $DEPS"))` is refused as a `sequence_expression`. Workaround: the same span edit. Needed: arguments treated as a list even with one item.
- **No range edit in ast-edit.** The span workaround mutates `startPos`/`endPos` on an Edit from `node.replace()`, because that's the only way to keep the hidden file tag `commitChanges` needs. Needed: `replaceRange(node, start, end, text)`, or Edits that keep their file when spread.
- **`ensureImport` edits overlap removals of the same import.** A caller's edit that adds a name to an import (an insertion inside the statement), or adds a new import at the end of one being removed, collides with removing the old one. Workaround: `pruneImports` returns the whole edit list and rewrites any React import another edit touched, from `root.edited(...)`. Needed: an import-aware pass in ast-edit (`pruneImports(root, edits)` as a jssg helper), or `ensureImport` and `remove` that merge.
- **Unused imports are only visible after the edits.** Removing an import whose last use an edit removes needs the file as it will be. Workaround: `root.edited(edits)`, then a scan for names. Needed: `pruneImports` (above), or `symbols()` on an edited root.

## Reading

- **No current file in a step.** `react()` is called inside a step but can't see which file the step is on, so it can't check the file's major when called. Workaround: every helper checks the file of its first argument (a node, or a record's `node`) the first time it sees that file (`checked()` in `src/version.ts`). Needed: the current file from `codemod/workflow` (or `forEachFile` passing it to models), so a model could check once, up front.

- **SgRoot has no language.** `symbols(lang)` needs the language, so `languageOf()` guesses it from the extension. Needed: `root.language()`.
- **`findAll` with a kind the grammar lacks throws** ("`rule` is not configured correctly"). The kinds vary: `jsx_fragment` and `function` exist in no grammar tested, `field_definition` is JS-only, `public_field_definition`/`type_identifier` are TS-only, and the `typescript` grammar has no JSX. Workaround: `findKinds()` tries each kind and skips the ones that throw. Needed: `kinds(lang)` or `hasKind()`, or a quiet empty result.
- **Cross-file references have no stable order and mixed node kinds.** `symbols().references` returns the `import_specifier` node itself for an import (not its identifier), can list an element's opening name twice, and orders files differently under load. Workaround: filter on the node's own kind, dedupe, and sort by file then position. Needed: references sorted by file and position, always naming the identifier.
- **No function-backed `lookup()`.** `usagesOf`, `declarationOf` and "renders" are plain functions, not `Lookup`s, so they can't compose with `crawl()`/`join()`. Needed: `lookup(fn)` for a model-defined relation.
- **Callback tests keep only the file under test.** A cross-file edit needs `runWorkflow({ host: "quickjs" })`. Workaround: the test harness wraps the same body in a `forEachFile` step. Not a bug, but `runCallback` could keep cross-file commits when asked.

## Callback rules

These are places where the model would declare "argument N is called with value V", or entry-point parameter values, if jssg grows that. Today each one is either refused or skipped.

- **Props through spreads.** `<Card {...props} />` and `function Wrapper(props) { return <Card {...props} /> }`: `renameProp` throws because it can't see which props flow into `Card`. A caller walk from `Card`'s props parameter back through `Wrapper`'s callers would find the real `color=` attributes.
- **Components passed as values.** `const map = { info: Badge }; <map[kind] />`, `lazy(() => import("./Badge"))`, `styled(Badge)` and `memo(Badge)` defined elsewhere. The model would declare: `lazy`'s argument returns a module whose default is a component, and `memo`/`forwardRef`/HOCs call their first argument with props.
- **Render props and children functions.** `<Theme.Consumer>{(t) => …}</Theme.Consumer>`, `<List renderItem={(item) => …} />`. The model would declare: a Consumer's child is called with the context value, so `t` resolves to the context type; a prop named `render*`/`children` may be called with arguments.
- **Hook callbacks.** `useEffect(fn)`, `useMemo(fn)`, `useCallback(fn)` and `useState(init)` call their first argument (`useState` lazily, with no arguments); a `setState(fn)` updater is called with the previous state. Callback rules would let `dataflow` follow state into updaters.
- **Entry points.** A component's props parameter is `typeof <Component {...attrs}>` at each JSX use. Declaring "a component's first parameter receives the attributes at each usage" would make prop values flow across files without the model following elements by hand.
