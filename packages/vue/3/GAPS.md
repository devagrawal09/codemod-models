# jssg gaps hit by the Vue 3 model

Each line covers what the model needed, the workaround, and what jssg would need.

## Reading

- **No Vue grammar.** A `.vue` file is HTML to jssg, with its script and every template expression as text. Workaround: `src/sfc.ts` reads the blocks, parses each one with `parse(lang, text)` behind a `/*@vue-block:N*/` marker, and `blockOf(node)` maps a node back to its file and offset. Needed: a Vue grammar, or an embedded-language API that parses a block and maps nodes and edits back.
- **The HTML grammar breaks on `<` inside `{{ }}`** (`{{ a < b }}` opens a tag). Workaround: the template is read by the model's own tokenizer, not the HTML tree. Needed: the same Vue grammar.
- **Blocks from different copies of the reader collide.** Each Vue-family model has a copy of `sfc.ts`; block ids live in a module map. Workaround: the registry and SFC cache are kept on `globalThis` under `Symbol.for("@codemod-models/vue-sfc")`. Needed: block parsing in jssg.
- **symbols() can't analyze a parsed block.** Workaround: imports are read from each script's own import statements and `require()` calls, with local shadowing checked by hand (`src/bindings.ts`). Needed: `symbols()` over parsed text.
- **No way to tell a recovered parse.** tree-sitter recovers from errors with `ERROR` nodes and MISSING nodes (empty identifiers), and there is no `isMissing()` or `hasError()`. Workaround: a template expression with an `ERROR` node or an empty identifier is rejected. Needed: `node.isMissing()` and `root.hasError()`.
- **`runCallback` can't select `.vue` files**, since no language owns the extension. Workaround: the tests run real workflows with `runWorkflow`. Needed: a file selector for `runCallback`.

## Editing

- **commitChanges takes edits only on a file's own tree.** Edits on a parsed block's nodes are rejected. Workaround: `lift(node, edits)` moves them to the smallest node of the `.vue` file's tree that holds the block, splicing the block's new text in. Needed: edits on parsed text that commit to the text's origin.
- **Edits from several helpers to one block overlap** once lifted, since each becomes an edit of the same holder node. Workaround: `combineEdits(root, edits)` cuts each lifted edit to the part it changes and splices them together. Needed: the same, inside commitChanges.
- **Node ranges are UTF-8 bytes; JavaScript strings index by UTF-16.** Workaround: offsets are converted by hand for any text with non-ASCII characters. Needed: character offsets on ranges, or a converter.
- **ast-edit's `code()` can't stand in for an object key.** A key place takes a `property_identifier`, and a shorthand property turns into a labeled statement. Workaround: `renameOption` edits the key's text. Needed: `code()` templates for keys.
