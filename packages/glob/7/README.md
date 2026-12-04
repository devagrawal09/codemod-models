# @codemod-models/glob-7

glob 7: a pattern, and the `cwd` and `root` it is matched under, decide which files are listed.

`glob().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the pattern and the `cwd` and `root` options of `glob(...)` (the module itself), `glob.glob`, `glob.sync`, `new glob.Glob(...)` and `new glob.GlobSync(...)` (paths).
- glob 7 has no `globSync`, `globIterate`, `iterate` or promise API: a callback is the third (or second) argument. `util.promisify(glob)` returns a function the facts do not follow.
- Verified against glob 7.2.3 (`glob.js`: `module.exports = glob`, `glob.sync`, `glob.glob`, `glob.Glob`, `glob.GlobSync`; README Options) and `@types/glob` 7.2.0. The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `glob`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 7.2.3; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
