# @codemod-models/simple-git-3

simple-git 3: every method starts `git` with an argv array; `raw`, and the remote and branch of `pull` and `fetch`, put values where git reads options; `clone` passes its paths after `--`.

`simpleGit().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks (command, argv)**: every argument of `raw`; the remote and branch of `pull`, `fetch`, `push`, `mergeFromTo`; `checkout`, `checkoutBranch`, `checkoutLocalBranch`, `show`, `revparse` (the first string); the options array or object of `clone` and `mirror`; the `binary` and `config` options of the factory and `customBinary(...)`. A value that starts with `-` is a git option; as in 4, every command's argv goes through the vulnerability check of `@simple-git/argv-parser` (not vendored), which refuses some of the options that run programs unless the `unsafe` option allows them, so they stay sinks.
- **Not command sinks**: the repository and directory of `clone` and `mirror` (passed as pathspecs). The repository is a URL sink; the directory, and the base directory of the factory and `cwd(dir)`, are path sinks.
- **Sensitive actions**: every method that starts git is `exec`.
- The instance comes from `simpleGit(...)`, the default export (`require('simple-git')(...)`, `import simpleGit from 'simple-git'`) or `gitP(...)`; `require('simple-git/promise')(...)` (deprecated) is reached as the default export of a specifier under `simple-git`. simple-git 3 has no `cmd` tag (4 only), `refName` or `remoteUrl`.
- Verified against simple-git 3.36.0 (`dist/typings/index.d.ts`, `dist/typings/simple-git.d.ts`, `dist/src/lib/types/index.d.ts`, `dist/cjs/index.js`, `promise.js`). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `simple-git`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.36.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
