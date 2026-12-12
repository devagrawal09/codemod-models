# @codemod-models/styled-components-dom-prop-report

Read-only list of **potential** v6 host-DOM leaks. This is an independent consumer of [styled-components-6](../styled-components/6/README.md), using its `inspect`, `FileFacts`, `ComponentFact`, `PropFact` and `SourceLocation`. It never applies edits, reads live DOM, or uploads findings.

## Public API

- `reportDomProps(root: SgRoot, path?) → DomPropFinding[]`: obtain candidate findings using the v6 model.
- `findPotentialLeaks(facts: FileFacts) → DomPropFinding[]`: evaluate model facts already loaded by a caller.
- `DomPropFinding`: component name and intrinsic element, prop name, source locations for the component and supporting evidence, plus an evidence class and the `potential` marker.

The report recognizes a shortlist of common styling-only prop names on intrinsic web components with no known local filter, polymorphism or file-level provider filter. JSX/attrs evidence identifies a concrete source site; a style read or type without a concrete use is weaker evidence. Transient props and standard DOM attrs are ignored. This is not a complete HTML validator and cannot see inherited forwarding policies or cross-file consumers. A found prop might still be filtered at runtime; an empty report does not establish safety.

```sh
# From the package directory
npx --yes codemod@2.2.1 workflow run -w . -t /path/to/checkout --allow-dirty --no-interactive --disable-analytics --no-color
```

The workflow emits JSON rows tagged `STYLED_DOM_PROP_REPORT` and returns the same structured data for composition; it only reads files.

## Checks

From this package, run `npm test` and `npm run typecheck`. The fixtures compare source bytes and structured findings.
