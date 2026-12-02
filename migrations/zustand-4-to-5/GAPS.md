# jssg gaps the migration ran into

Gaps in reading Zustand code are in the models' GAPS.md.

## Reads

- **No value-shape analysis.** Whether a selector returns a fresh object every
  call decides whether Zustand 5 loops. The migration goes by the model's
  syntactic `result`; a selector that calls a helper is `unknown` and left
  alone. `dataflow` answering "can this expression return a new reference"
  would settle those.

## Edits

- **`code()` can't stand for an argument list.** Wrapping an argument in
  `useShallow(...)` while dropping the next argument wanted a replacement for
  the `arguments` node, but `code("($A)")` parses as a parenthesized
  expression and is refused. The migration replaces the whole call instead.
- **Import rewrites collide.** Default-to-named rewrites, dropped names and
  added names all touch the same statements, and separate edits overlap. The
  migration builds one plan per file and rewrites each changed statement
  whole (the Solid Router model does the same).
