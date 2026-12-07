# @codemod-models/shelljs-0.10

ShellJS 0.10: `exec` runs a shell string; `cmd` runs one program with argv; `rm`, `mv`, `cp`, `mkdir`, `touch`, `sed -i` and `.to()` change files.

`shelljs().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the string of `exec`, also piped from a result (`cat(file).exec(command)`) (a shell string); the program of `cmd` (argv); the paths of `rm`, `cp`, `mv`, `mkdir`, `touch`, `ln`, `chmod`, `cat`, `head`, `tail`, `sort`, `uniq`, `ls`, `find`, `cd`, `pushd`, `test`, `grep`, `sed` (the files after the options string, the expression and the replacement) and the file of `.to()` / `.toEnd()` on a result.
- **Sensitive actions**: `exec` (also piped), `cmd` are `exec`; `rm` is `fs-delete`; `cp`, `mv`, `mkdir`, `touch`, `ln`, `chmod`, `sed` (only with `-i`), `.to()`, `.toEnd()` are `fs-write`.
- Verified against shelljs 0.10.0 (`src/exec.js`, `src/cmd.js`, `src/sed.js`, `src/common.js`) and `@types/shelljs` 0.10.0; see `docs/security-models/verification/command-path-http-platform.json` (the piped `exec`: `majors-injection-stores.json`).

It knows only `shelljs`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 0.10.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
