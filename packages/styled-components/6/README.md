# @codemod-models/styled-components-6

Read and compose edits against the standalone styled-components **6.x web** model in a Codemod-hosted TypeScript workflow. It has no other model dependencies and performs no file writes. Locations carry the target-relative path, AST byte offsets, and one-based line/column values.

## Public API

- `inspect(root: SgRoot, path?) → FileFacts`: inspect ESM binding identities and recognized native/composite styled templates, including same-file JSX props, template reads, transient `$props`, simple inline prop types, attrs, component and provider filters, theme reads/providers/hooks, and directly attributed `css` and `keyframes` calls and tagged templates.
- `editIdentifier(node, value) → Edit`, `editTemplateNode(node, value) → Edit`, `editAttrsArgument(node, value) → Edit`: return node-bound JSSG edits; they do not write or commit anything.
- `Node`, `Located`, `SourceLocation`, `BindingRole`, `BindingFact`, `ComponentFact`, `PropFact`, `AttrsFact`, `ForwardingFact`, `ThemeFact`, `HelperFact`, `FileFacts`.

- `editForwardingFilter(spec: FilterSpec) → Edit[]`: render a v6 prop predicate signature and optionally replace selected identifier references with a supplied validator binding.
- `editAttrsFactory(spec: AttrsFactorySpec) → Edit`: render a single attrs callback instead of a property-level callback.
- `editTransientProp(node, name) → Edit`: render a transient prop key or aliasing destructuring.
- `editRemoveAttribute(attribute) → Edit`: remove a JSX attribute, including its preceding spacing, by replacing the tag.
- `editSourcePreamble(root, point, notes, validatorImport?) → Edit | null`: add version-neutral note text and optionally import a validator after directives using the supplied statement anchor; it does not apply edits.
- `FilterSpec` and `AttrsFactorySpec`: node-bound edit inputs. The caller must provide related nodes from the same file and ensure edits do not overlap.

The second component-filter callback argument is modeled as the render target. Absent local filtering is not proof of leak, since the caller might install a provider-level forwarding predicate outside the file.

This is static evidence, not React execution: dynamic or shadowed bindings, imported component implementations, non-inline types, spreads, complex expressions, CommonJS/namespace imports, and the native package are not resolved. Use each returned fact's node or location; unsupported imports and parser recovery are exposed separately.

The read-only [inventory example](examples/inventory) emits per-file inventory summaries. Consumers can instead import the scoped package into a workflow in their own project.

## Checks

From this package, run `npm test` and `npm run typecheck`. The fixtures compare source bytes and structured findings.
