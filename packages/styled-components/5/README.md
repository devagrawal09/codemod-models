# @codemod-models/styled-components-5

Read and compose edits against the standalone styled-components **5.x web** model in a Codemod-hosted TypeScript workflow. It has no other model dependencies and performs no file writes. Locations carry the target-relative path, AST byte offsets, and one-based line/column values.

## Public API

- `inspect(root: SgRoot, path?) → FileFacts`: inspect ESM binding identities and recognized native/composite styled templates, including same-file JSX props, template reads, transient `$props`, simple inline prop types, attrs, component and provider filters, theme reads/providers/hooks, and directly attributed `css` and `keyframes` calls and tagged templates.
- `editIdentifier(node, value) → Edit`, `editTemplateNode(node, value) → Edit`, `editAttrsArgument(node, value) → Edit`: return node-bound JSSG edits; they do not write or commit anything.
- `Node`, `Located`, `SourceLocation`, `BindingRole`, `BindingFact`, `ComponentFact`, `PropFact`, `AttrsFact`, `ForwardingFact`, `ThemeFact`, `HelperFact`, `FileFacts`.

- `inspectLegacy(root) → LegacyFacts`: richer v5 source facts about inline validator parameters/references, static polymorphic attrs, function-valued object attrs, locally closed styling prop usages and constant vendor prefix controls. Includes an ordered set of diagnostics for patterns that could not be analyzed safely, a preamble insertion anchor, names already in use, and any directly reusable Emotion validator binding.
- `LegacyFacts`, `LegacySite`, `LegacyDiagnostic`: tagged structural observations and diagnostic codes. These contain v5 syntax/semantics, not migration output.

The second component-filter callback argument is modeled as the default DOM validator. One-variable `.attrs()` field callbacks may be read as stale source but were already removed in v5; do not infer valid runtime semantics from their recognition.

This is static evidence, not React execution: dynamic or shadowed bindings, imported component implementations, non-inline types, spreads, complex expressions, CommonJS/namespace imports, and the native package are not resolved. Use each returned fact's node or location; unsupported imports and parser recovery are exposed separately.

The read-only [inventory example](examples/inventory) emits per-file inventory summaries. Consumers can instead import the scoped package into a workflow in their own project.

## Checks

From this package, run `npm test` and `npm run typecheck`. The fixtures compare source bytes and structured findings.
