# Gaps in request-2-to-fetch

**Fixtures.** All 19 of Dot's transform fixtures (`tests/fixtures`) and all 12 target fixtures
(`tests/workflow-fixtures`) match Dot's expected output byte for byte, and a second run changes nothing.
No deliberate differences.

- **Same scope as Dot's codemod.** It keeps Dot's rules and messages so the fixtures pass unchanged. The
  request-2 model reads more than this moves (`PUT`/`DELETE` shortcuts, `qs`, `timeout`, `defaults()`), and
  web-platform-1 can write it (`query`, `timeout` in `FetchParts`), but moving them changes behavior Dot's
  fixtures pin as flagged (`options-not-converted`). Moving `qs` to `URLSearchParams` and `timeout` to
  `AbortSignal.timeout` is the obvious next step, behind its own fixtures.
- **The response chain is text.** The `.then(async response => ...)` that reads the body as request's
  `json: true` does and rejects non-2xx as request-promise does is request's semantics, so it lives here, not
  in web-platform-1. The fetch call itself is built by `fetchCallText({ ..., global: true })`.
- **Uses by name.** Like Dot, a binding's uses are the identifiers with its name (`usesOf` in request-2), not
  scope-resolved references, so a local that shadows it flags the binding (`shadowed`). That is conservative:
  it never moves a call it shouldn't.
- **The Node target guard is js-modules-1's.** `oldNodeTarget` reads package.json, `.nvmrc`, action and CI YAML.
  It is runtime knowledge, not request's, so it moved to the module-system concept model (as `nodeTargetBelow`,
  with `oldNodeTarget` its "below 18" form); this package re-exports it, and node-fetch-to-fetch imports it from
  there.
- **TODO comments are `insertBefore` edits** (codemod/ast-edit), not Dot's raw position edits, which
  `commitChanges` refuses.
- **No dependency edits.** Like Dot, it never removes `request` from package.json; a later run of a
  dependency step could drop it when no file is left for you.
- **Not ported:** Dot's `verification/` loopback and public-repo smoke scripts.
