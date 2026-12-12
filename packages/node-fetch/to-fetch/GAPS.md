# Gaps in node-fetch-to-fetch

**Fixtures.** All 14 of Dot's transform fixtures (`tests/fixtures`) and all 5 target fixtures
(`tests/workflow-fixtures`) match Dot's expected output byte for byte, and a second run changes nothing.
No deliberate differences.

- **Same scope as Dot's codemod.** The node-fetch models now read more (node-fetch's own options, how the
  response is reached), and web-platform-1 can rebuild a call from parts, but this keeps Dot's rule: only the
  callee changes (`replaceCalleeWithFetch`), the arguments stay as written. Rewriting `timeout` (node-fetch 2)
  to `AbortSignal.timeout` or `res.buffer()` to `Buffer.from(await res.arrayBuffer())` would be next, behind
  new fixtures.
- **Majors read alike.** node-fetch 2 and 3 call shapes are the same, so both models expose the same reads;
  the workflow picks one by the declared range, and the fixtures (which declare none) run on node-fetch-3.
- **Uses by name.** Like Dot, uses of a binding and of a response are identifiers with the same name, not
  scope-resolved references, so a shadowing local flags the binding (`shadowed-response`). Conservative.
- **The Node target guard comes from js-modules-1** (`oldNodeTarget`), the module-system concept model,
  which reads the target's Node version for every migration; request-2-to-fetch uses it too.
- **TODO comments are `insertBefore` edits** (codemod/ast-edit), not raw position edits.
- **No dependency edits.** Like Dot, `node-fetch` stays in package.json.
- **Not ported:** Dot's `verification/` loopback scripts.
