# @codemod-models/styled-components-5-to-6

Native Codemod 2.2 workflow and a reusable source-only migration. The file-level classifier lives in the v5 model and the syntax edits in the v6 model. Only `workflow.ts` calls `commitChanges()`. No dependency bumps.

## Public API

- `planMigration(root: SgRoot) → MigrationPlan`: compose source facts into node-bound target edits plus diagnostics, without committing.
- `migrateText(root: SgRoot) → string | null`: convenience adapter for JSSG fixtures or other pipelines; returns replacement text and does not write.
- `reviewMessages`: display text keyed by v5 diagnostic codes.
- `MigrationPlan`: `edits: Edit[]` and `diagnostics: LegacyDiagnostic[]`.
- Source model: `inspectLegacy`, `LegacyFacts`, `LegacySite` and `LegacyDiagnostic` from [styled-components-5](../5/README.md). Target model: `editAttrsFactory`, `editForwardingFilter`, `editIdentifier`, `editRemoveAttribute`, `editSourcePreamble` and `editTransientProp` from [styled-components-6](../6/README.md).

## Migration boundaries

| Pattern | Automatic change or review boundary |
| --- | --- |
| Old `shouldForwardProp` validator | In literal `.withConfig()` options, inline arrow functions, function expressions, and object methods that invoke their old validator on the prop directly now call `@emotion/is-prop-valid`. A used v5 third argument keeps its name/body and moves to the v6 second position. Add `@emotion/is-prop-valid` as a **direct dependency** wherever a helper import was added; this workflow does not edit manifests. One-argument predicates are already supported and stay as-is. Deferred/escaped validators and dynamic configs are flagged. |
| Styling-only props | Prefixes known non-DOM styling props (e.g. `primary`, `variant`, `isActive`) with `$` across a bare native styled template, straightforward interpolation reads/destructuring, a supported inline TypeScript prop key, and every explicit same-file JSX use of that local component. Exported/aliased components, spreads, polymorphic call sites, other styling expressions, and unresolved signatures are flagged, not renamed. A global forwarding policy remains a manual alternative. |
| `.attrs()` | Converts static `$as` to `as` only on a closed local native definition with no conflicting attr or JSX override. Flags ambiguous legacy `$as` / `$forwardedAs` uses. Normalizes the narrow v4-era object syntax containing one function-valued field and literal siblings into a single callback; this field form was **already removed in v5**, so this is stale-code cleanup, not claimed v5 runtime parity. Existing valid object and callback forms stay unchanged. |
| Other changes | Removes always-true `disableVendorPrefixes` on a directly imported JSX manager to preserve disabled prefixes. Flags dynamic prefix switches, old Stylis plugins and some bare nested pseudo-selectors, legacy types, `withComponent`, and unattributed syntax. |

No cross-file type/API rename, native import rewrite, CSS rewrite, package/config changes, dependency installs, or exhaustive breaking-change audit. In particular, `withComponent` is flagged rather than automatically turning a reusable component API into a call-site `as` prop. Automatic rewrites cannot detect all existing global forwarding policies or repository-level export conventions outside the parsed file. Read the official [v6 migration notes](https://styled-components.com/docs/faqs#what-do-i-need-to-do-to-migrate-to-v6) and run the upgraded build and app tests.

## Checks

From this package, run `npm test` and `npm run typecheck`. The fixtures check preview output and run the native workflow twice to verify idempotence.
