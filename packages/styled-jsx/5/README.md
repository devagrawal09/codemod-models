# @codemod-models/styled-jsx-5

Facts about styled-jsx 5 in a source file, whatever a codemod migrates to. `readStyledJsx(root)` (a tsx parse) gives:

- `blocks`: each `<style jsx>`, with `scope` (`scoped`, `global`, or `none` for one the compiler leaves as written
  because it isn't a direct child of a JSX element or fragment) and `css` (`literal`, `interpolated`, `external`).
- `cssTags`: `css`, `css.global` and `css.resolve` templates of a `styled-jsx/css` import. `cssImports` gives the lines of the static imports themselves.
- `ambiguousStyles`: `<style global>` without `jsx`, or spread attributes whose markers can't be determined.
- `registry` / `providers`: lines using `createStyleRegistry` or `useStyleRegistry`, and lines rendering `StyleRegistry`.
- `unknown`: `styled-jsx/macro`, `require` or `import()` of styled-jsx, a re-export of `styled-jsx/css`, and a block
  whose child isn't a template, string or binding.
- `needsCompiler` and `usesStyledJsx`.

`mayUseStyledJsx(text)` is a cheap test before parsing.
`mdxStyleSites(text)` finds possible style sites for diagnostics and ignores fenced examples. It is not an MDX parser or a compiler contract.

The tests compare the model with `styled-jsx/babel` on the same snippets.
