# Migration report contract v1

The report is a deterministic readiness record, not an automatic parity claim. All
four workflows use the same package and keep their existing protection checks.
It never embeds environment values, private data, untranslated copy, raw shell
output, or input source fragments. Producers use bounded, check-owned messages.

- `schemaVersion`: `"1.0"`.
- `workflow`: stable workflow package name.
- `status`: `"refused"` writes no app sources; `"planned"` is a read-only result;
  `"migrated"` means the source commit stage completed, **not** that all builds,
  tests or behavior comparisons passed.
- `issues`: one sorted entry per stable check id, not a hash of the diagnostic
  message. Each includes `bucket` (owner action, generic gap, or known difference),
  `severity`, sorted `locations`, `done`, `next`, and `verify`.
  App-specific entries supply `appChange`: the source shape to produce, not
  manual edits to migrated output. Generic gaps supply `workflowChange`: step,
  package-relative file and extension point, model and fact, source recognition,
  target emission, parity/refusal rule, fixture and test gates. Where both
  approaches work, include both and a `smallerChange` recommendation.
  Each entry ends with `rerun: {supported, instructions}` distinguishing a safe
  replan on unchanged source, incremental resume, and a required source replay.
- `routes`: proved route patterns, repo-relative source paths and sample URLs.
  A dynamic route's `codemod-sample` is synthetic; replace it with a comparable
  fixture ID where required. Unknown routing or required data is not fabricated.
- `checks`: graded independently where their prerequisites exist. An
  `unavailable` check names the missing prerequisite so absence is not mistaken
  for a pass. Filesystem guards, unsupported transports or missing models may
  legitimately make downstream checks unavailable.

Adapters own the facts and explicitly record unmapped checks; the shared module
does not infer a security classification from a free-text message. No generated
copy/body, environment variables, clock, absolute environment path or random ID
goes in the report. Positive reports ship alongside each workflow's marker.
Explicit report destinations are additive JSON sidecars, not permission to
overwrite code or an existing file. Adapters must check physical containment and
existing-file collisions in their workflow context. A refused migration may only
write the explicitly requested report, never app sources.

Run the bundled probe with the JSON report and the two loopback origins:

```sh
node probe.mjs report.json http://127.0.0.1:3000 http://127.0.0.1:3001
```

Use paired builds with the same fixture data and environment. The probe reports
ordered HTTP hops, Location and Content-Type, final title, and a body digest.
Unmodeled differences still require review; synthetic URL parity cannot prove
authenticated flows, data equality for unknown IDs, browser hydration, or cache
timing. Keep raw captures local and analyze any reported body mismatch.
