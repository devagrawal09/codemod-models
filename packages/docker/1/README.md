# @codemod-models/docker-1

A Dockerfile model for codemods. It reads a Dockerfile as stages and instructions, tells you what `COPY`, `CMD`, `ENTRYPOINT` and `ENV` say, and rebuilds the file from edits. It has no framework knowledge: a framework's model describes its own image recipe with these pieces.

```ts
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { docker } from "@codemod-models/docker-1";

await step(
  forEachFile({ include: ["**/Dockerfile*"] }, (file) => {
    const { read, copyOf, replace, rewrite } = docker();
    const image = read(file.text);
    const edits = image.instructions.flatMap((i) => (copyOf(i)?.from === "build" ? [replace(i, i.text.replace("--from=build", "--from=builder"))] : []));
    commitChanges(rewrite(file.path, image, edits).changes);
  }),
);
```

## Reading

| Piece | Gives |
| --- | --- |
| `read(text)` | `{ lines, instructions, stages }`. Each instruction has a source line range; continuations and heredoc bodies stay with their instruction. `text` and `args` describe the instruction header, not the heredoc body. |
| `stageOf(dockerfile, instruction)` | the stage an instruction is in |
| `copyOf(instruction)` | shell or JSON `COPY`/`ADD`: `flags` as written, `from`, `sources`, `destination`; null for heredoc copies or unsupported argument syntax |
| `commandOf(instruction)` | a `CMD` or `ENTRYPOINT`: `form` (`exec` or `shell`) and `argv` |
| `envOf(instruction)` | the variables an `ENV` sets, in either spelling |
| `workdirAt(stage, instruction)`, `variableWorkdirAt(stage, instruction)` | the known absolute working directory before the instruction (including inheritance from an earlier stage), or null; whether it depends on a variable in a `WORKDIR`. Neither expands variables nor inspects external base images. |
| `commentAbove(dockerfile, instruction)` | the comment directly above it |
| `stagesCopying(dockerfile, matches)` | the stages that copy a source `matches` accepts: which stage takes which app or build output |
| `joinPath(base, ...parts)` | an absolute container path, `.` and `..` resolved |

## Writing

`replace(instruction, text)` and `remove(instruction)` return edits; `apply(dockerfile, edits)` returns the new text and `lineOf(instruction)`, the line each kept instruction starts at. Removing an instruction also removes the comments directly above it (except Dockerfile parser directives). Unchanged lines retain their whitespace; replacement lines retain CRLF in a CRLF file. `rewrite(path, dockerfile, edits)` is `apply` with `changes`: the whole-file changes that replace the file, for `commitChanges()` in the same step or a later one. Nothing is written by the model.

## Server recipes

`ServerRecipe` is the shape two framework models meet on: the part of a stage that copies one built app's server into the image and starts it (the copy, the working directory, what only that build output needed, the commands). A model that knows a framework's image describes it as server recipes, and another gives the edits that rewrite one for its own build output; a workflow passes one to the other.
