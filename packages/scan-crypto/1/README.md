# @codemod-models/scan-crypto-1

Tool model: the candidate line scanner of [Factory-AI/migrate-post-quantum](https://github.com/Factory-AI/migrate-post-quantum)
at `6f636d23` (MIT, see `LICENSE.migrate-post-quantum`).

```ts
import { scanCrypto } from "@codemod-models/scan-crypto-1";
const scan = scanCrypto();
const { candidates, suppressed } = scan.candidates(file.path, file.text);
```

A candidate is a place to read (`pattern`, `family`, `file`, `line`, and for a manifest the `library` and
`ecosystem`). It is never a finding, and it carries no text from the file.

## What is upstream's

- `src/patterns.ts` is upstream `skills/migrate-post-quantum/crypto-patterns.json`, unchanged (wrapped as a module,
  because the workflow engine does not load `.json`).
- `candidates()` follows upstream `skills/migrate-post-quantum/scan-crypto.cjs` (the per-line pattern loop, the
  manifest library match, the private-key block skip, the per-pattern cap of 8).
- `SECRET_FILE`, `KEY_FILE` follow the intent of upstream `SECRET_FILE` / `UNOPENED_KEY_FILE` / `KEY_FILE` in
  `scan-crypto.cjs`.

## What was changed

- No excerpts at all: file and line only.
- No file walk: the caller walks (a workflow's `forEachFile`, which respects `.gitignore`).
- Secret and key files are given as globs (`secretGlobs`) so the caller can exclude them and they are never opened.
