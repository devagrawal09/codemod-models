# @codemod-models/shelljs-0.8

ShellJS 0.8: `exec` runs a shell string; `rm`, `mv`, `cp`, `mkdir`, `touch`, `sed -i` and `.to()` change files.

`shelljs().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the string of `exec`, also piped from a result (a shell string); the paths of `rm`, `cp`, `mv`, `mkdir`, `touch`, `ln`, `chmod`, `cat`, `head`, `tail`, `sort`, `uniq`, `ls`, `find`, `cd`, `pushd`, `test`, `grep`, `sed` (the files after the options string, the expression and the replacement) and the file of `.to()` / `.toEnd()` on a result.
- **Sensitive actions**: `exec` (also piped) is `exec`; `rm` is `fs-delete`; `cp`, `mv`, `mkdir`, `touch`, `ln`, `chmod`, `sed` (only with `-i`), `.to()`, `.toEnd()` are `fs-write`.
- Same facts as 0.10 except `cmd`, which 0.8 does not have (`commands.js` does not list it and there is no `src/cmd.js`; `@types/shelljs` 0.8.17 declares it anyway). `require('shelljs/global')` puts the same commands in the global scope; those calls are not modeled.
- Verified against shelljs 0.8.5 (`commands.js`, `shell.js`, `src/exec.js`, `src/exec-child.js`, `src/sed.js`, `src/to.js`, `src/common.js`, README) and `@types/shelljs` 0.8.17. The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `shelljs`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 0.8.5; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
