# @codemod-models/chai-4

Chai 4 for jssg codemods: where `expect`, `assert` and `should` come from (named imports and
requires with their aliases, the module itself as `chai`, members read off it like
`const expect = chai.expect` and `const should = chai.should()`, and the globals
`chai/register-*` installs), every assertion in the three styles with `expect` and `should` chains
parsed into parts (language chains, flags, assertions, and words Chai 4 doesn't know, usually a
plugin's), assert calls, and `chai.use(plugin)` with the module each plugin comes from.

The factory checks that the file's package (the nearest package.json declaring `chai`) declares 4
and throws otherwise. Chai has no config file.

```ts
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { chai } from "@codemod-models/chai-4";

// Assertions that use a plugin's words (chai-as-promised's `.eventually`, sinon-chai's `.calledWith`).
export default async function main() {
  return step("plugin words", forEachFile({ include: "test/**/*.js" }, (file) => {
    const ct = chai();
    return ct.findAssertions(parse(file).root()).filter((a) => a.unknown.length).map((a) => ({ file: file.path, words: a.unknown.map((p) => p.name) }));
  }));
}
```

## API

`chai({ checkVersion?, globals?, should? })` returns the helpers below. Call it inside a step.
`globals` lists names to read as Chai's when the file doesn't declare them (a runner's setup that
registers `expect`, say); `should: true` reads `x.should` chains even where the file never calls
`should()`. JavaScript is read as TSX.

### Records

- **`Assertion`**: `{ style, node, base, baseName, subject, message, parts, flags, negated, assertions, unknown, method, args, statement, comments }`. `style` is `expect`, `should` or `assert`; `node` is the whole expression; `parts` the chain after the base; `assertions` the parts that assert (more than one is a chained assertion, `.a("string").and.lengthOf(2)`); `unknown` the parts Chai 4 doesn't know; `method` and `args` are an assert call's (`assert.equal(a, b)`, also `should.exist(x)`); `statement` says it is a statement of its own.
- **`ChainPart`**: `{ name, node, member, call, args, kind }`. `kind` is `chain` (`to`, `be`), `flag` (`not`, `deep`, and an uncalled chainable such as `.include` before `.members`), `assertion` or `unknown`.
- **`Import`**: `{ name, local, kind, specifierNode, localNode, statementNode, typeOnly }`. `name` is the export, or `chai` for the module; `kind` is `import`, `require` or `member`.
- **`ChaiUse`**: `{ node, name, assertion, plugin }`: every reference to a Chai binding, with the assertion it starts.
- **`Plugin`**: `{ node, pluginNode, name, module }`. **`OpaqueBinding`**: side-effect and deep imports (`chai/register-should`), other requires, `import("chai")`.

### Read

| Helper | Returns |
| --- | --- |
| `findProjects()`, `projectOf(node)` | packages on Chai 4; the package of a file |
| `findImports(node)`, `findOpaqueBindings(node)`, `exportOf(identifier)`, `findUses(node)` | Chai bindings and references |
| `shouldEnabled(node)` | whether `x.should` chains are Chai's in the file |
| `findAssertions(node)`, `chainFrom(node)` | assertions; a chain read outwards from any node |
| `findPlugins(node)` | `chai.use(...)` calls |

### Edits

```ts
ct.ensureImports(root, ["assert"]);
// import { expect } from "chai";   ->  import { expect, assert } from "chai";
```

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```
