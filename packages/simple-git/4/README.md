# @codemod-models/simple-git-4

simple-git 4: every method starts `git` with an argv array; `raw`, and the remote and branch of `pull` and `fetch`, put values where git reads options; `clone` passes its paths after `--`.

`simpleGit().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks (command, argv)**: every argument of `raw`; the remote and branch of `pull`, `fetch`, `push`, `mergeFromTo`; `checkout`, `checkoutBranch`, `checkoutLocalBranch`, `show`, `revparse` (the first string); the options array or object of `clone` and `mirror`; the `binary` and `config` options of `simpleGit(...)` and `customBinary(...)`. git is the program in each case; a value that starts with `-` is a git option, and `--upload-pack`, `-c core.sshCommand=...` and similar options run programs (`fetch` refuses `--upload-pack`; every command's argv also goes through the vulnerability check of `@simple-git/argv-parser`, which is not vendored and refuses some of these options unless the `unsafe` option allows them, so they stay sinks).
- **Not command sinks**: the repository and directory of `clone` and `mirror` (passed after `--` as pathspecs), and the values of the `cmd` tag (each one argument, never an option, `ext::` and `fd::` refused). The repository of `clone` and `mirror` is a URL sink (what is fetched); the directory, and the base directory of `simpleGit(dir)` and `cwd(dir)`, are path sinks.
- **Sensitive actions**: every method that starts git is `exec`.
- simple-git 4 has no default export. Methods return the instance, so a chained receiver is matched through `types` (`SimpleGit`).
- Verified against simple-git 4.1.0 (`dist/src/typings/simple-git.d.ts`, `dist/src/typings/types.d.ts`, `dist/index.cjs`, readme); see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `simple-git`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 4.1.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
