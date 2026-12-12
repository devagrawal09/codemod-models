# @codemod-models/sinon-19

Sinon 19 for jssg codemods: test doubles (stubs, spies, fakes, mocks, `replace*` and
`createStubInstance`) made through the `sinon` module, its named exports or a sandbox, what each
replaces (`stub(obj, "method")`), the behaviors chained on it (`.returns`, `.resolves`,
`.withArgs(...)`), where it is stored, its later uses (calls, behaviors set later, call history such
as `.calledOnce`, `sinon.assert.*`, resets, restores, and anything else), sandboxes, and the restore
calls (`stub.restore()`, `obj.method.restore()`, `sandbox.restore()`, `sinon.restore()`,
`verifyAndRestore()`) with the doubles each one restores.

The factory checks that the file's package (the nearest package.json declaring `sinon`) declares 19
and throws otherwise. Sinon has no config file.

```ts
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { sinon } from "@codemod-models/sinon-19";

// Stubs that replace a method and are never restored.
export default async function main() {
  return step("unrestored", forEachFile({ include: "test/**/*.js" }, (file) => {
    const st = sinon();
    return st.findUnrestored(parse(file).root()).map((d) => ({ file: file.path, stub: `${d.target!.text()}.${d.property}` }));
  }));
}
```

`@codemod-models/sinon-19-unrestored-stubs` (in [`../19-unrestored-stubs`](../19-unrestored-stubs)) is
that codemod, with a test.

## API

`sinon({ checkVersion? })` returns the helpers below. Call it inside a step. JavaScript is read as
TSX. Since Sinon 5 the module is itself the default sandbox: `sinon.stub()` and a named `stub()`
belong to it, and `sinon.restore()` restores them; the model calls it sandbox `-1`.

### Records

- **`Double`**: `{ kind, node, api, sandbox, target, property, propertyNode, wholeObject, behaviors, expression, binding, bindingKind, needsRestore, index }`. `kind` is `stub`, `spy`, `fake`, `mock`, `replace` or `stubInstance`; `sandbox` is an index into `findSandboxes`, or -1; `expression` is the creation with its chained behaviors; `bindingKind` is `const`, `let`, `var`, `assign` (`x = ...`), `member` (`this.x = ...`) or null; `needsRestore` says it replaces something on an object.
- **`DoubleUse`**: `{ node, method, call, category }`. `category` is `call`, `behavior`, `history`, `assertion` (`sinon.assert.calledWith(stub, ...)`), `restore`, `reset` or `other` (it escapes: passed to a helper, stored elsewhere).
- **`Sandbox`**: `{ node, binding, index }`. **`Restore`**: `{ node, method, kind, double, sandbox }`, `kind` is `double`, `sandbox` or `default`.
- **`Import`**: `{ name, local, kind, ... }`, `name` is the export or `sinon` for the module. **`SinonUse`**: every reference to a Sinon binding, with the double, sandbox or restore it makes.

### Read

| Helper | Returns |
| --- | --- |
| `findProjects()`, `projectOf(node)` | packages on Sinon 19; the package of a file |
| `findImports(node)`, `findOpaqueBindings(node)`, `exportOf(identifier)`, `findUses(node)` | Sinon bindings and references |
| `findDoubles(node)`, `findSandboxes(node)`, `usesOf(double, node)` | doubles, sandboxes, a double's uses |
| `findRestores(node)`, `restoresOf(double, restores)`, `findUnrestored(node)` | restore calls, and what they restore |

### Edits

```ts
st.ensureImports(root, ["spy", "restore"]);
// import { stub } from "sinon";   ->  import { stub, spy, restore } from "sinon";
```

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```
