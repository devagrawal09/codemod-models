# @codemod-models/pydantic-1

A [Pydantic](https://docs.pydantic.dev/1.10/) 1 model for jssg codemods. It reads a Python app's Pydantic 1 code as static data: models and their fields (with v1's required/optional rules), `Config` classes and class keywords, validators, Pydantic dataclasses, calls of the model API on classes and instances, constrained types, custom types, and the places code builds or catches validation errors.

It is built on jssg's public APIs (`codemod/ast-grep`, `codemod/files`, `codemod/deps`), knows only Pydantic 1, and recognizes Pydantic through import bindings (`from pydantic import BaseModel as B`, `import pydantic`, `from pydantic import fields`, `from pydantic.v1 import ...`, module-level aliases, workspace re-exports), never by bare name. Call it inside a workflow step.

```ts
import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { pydantic } from "@codemod-models/pydantic-1";

export default async () => {
  await step("List required fields", forEachFile("**/*.py", (file) => {
    const root = parse(file).root();
    const { findFields } = pydantic();
    return findFields(root).filter((f) => f.required).map((f) => f.name);
  }));
};
```

```python
# In
class User(BaseModel):
    id: int
    nickname: Optional[str]              # v1: optional, defaults to None
    email: str = Field(..., alias="mail")
    tags: List[str] = Field(default_factory=list)

# findFields(root).map((f) => [f.name, f.required, f.alias])
[["id", true, null], ["nickname", false, null], ["email", true, "mail"], ["tags", false, null]]
```

```python
# In
def export(u: User):
    return u.dict(exclude_unset=True)

# findModelCalls(root).map((c) => [c.method, c.receiver])   (u's type comes from typeOf)
[["dict", "instance"]]
```

## Shape

- `pydantic({ checkVersion? })` is called inside a step. Each helper checks the file it is given: the nearest directory at or above it whose `requirements*.txt`/`.in`, `pyproject.toml` (PEP 621 or Poetry), `setup.py`, `setup.cfg` or `Pipfile` declares `pydantic` decides the major (a lockfile's installed version wins when there is exactly one). On 1.x, `pydantic` and `pydantic.v1` serve Pydantic 1; on 2.x and later only `pydantic.v1` does, and the rest of the file is ignored. No declaration, or one that names no major, throws with the file's path. `checkVersion: false` reads both modules. Unknown options throw.
- **Read helpers** return plain records `{ node, ...fields }`; node-valued fields end in `Node`.
- **Static where written.** `staticValue` reads literals and module-level constants across files; anything computed is `undefined` and its node is still there.

## Read

| Helper | Returns |
| --- | --- |
| `findModels(node)` / `modelOf(node)` / `isModel(node)` | Classes that inherit `BaseModel`, `GenericModel` or `BaseSettings`, directly or through workspace classes: `name`, `nameNode`, `kind` (`model`, `generic`, `settings`), `baseNodes`, `baseModelNode` (the Pydantic base reached), `root` (has `__root__`), `generic` |
| `findFields(node)` / `fieldOf(node)` | Fields: `name`, `annotationNode`, `annotated`, `valueNode`, `fieldCallNode`, `defaultNode`, `defaultFactoryNode`, `required`, `optional`, `alias`, `modelNode`. Skips `ClassVar`, private names, methods and reused validators |
| `isOptionalAnnotation(node)` | `Optional[X]`, `Union[X, None]`, `X \| None`, `Any`, quoted or not |
| `findConfigs(node)` / `configOptions(config)` / `optionValue(option)` | `class Config` and class keywords: `kind` (`class`, `keywords`), `baseNodes`, `options` (`name`, `valueNode`, `kind`: `value` or `method`). `optionValue` reads the literal, with `Extra.forbid` as `"forbid"` |
| `findValidators(node)` | `@validator`, `@root_validator` and `validator(...)(fn)` reuse, on models and dataclasses: `kind` (`field`, `root`), `name`, `fields`, `pre`, `always`, `eachItem`, `checkFields`, `allowReuse`, `skipOnFailure`, `parameters`, `dynamic` (a keyword it can't read), `decoratorNode`, `otherDecoratorNodes`, `functionNode` |
| `findDataclasses(node)` | `@pydantic.dataclasses.dataclass` classes: `name`, `decoratorNode`, `configNode` |
| `findModelCalls(node)` | The model API (`dict`, `json`, `copy`, `parse_obj`, `parse_raw`, `parse_file`, `from_orm`, `schema`, `schema_json`, `construct`, `validate`, `update_forward_refs`, `__fields__`, `__fields_set__`...) on a receiver shown to be a model: the class, `cls`/`self`, a constructor call, a method that returns an instance, or a value whose type is a model (`typeOf`). `method`, `receiver` (`class`, `instance`), `called`, `receiverNode`, `modelNode` |
| `findUnresolvedModelCalls(node)` | Calls of methods only models have (`parse_obj`, `from_orm`...) on receivers it couldn't resolve, for a person to check |
| `findCalls(node, names?)` | Calls of Pydantic functions (`parse_obj_as`, `create_model`, `validate_arguments`, `constr`...): `name`, `module`, `calleeNode` |
| `findConstrainedTypes(node)` | `con*()` calls and `Constrained*` subclasses: `kind` (`call`, `class`), `factory`, `itemTypeNode`, `constraints` (`name`, `valueNode`) |
| `findTypeUses(node)` | Uses of Pydantic's own types (`EmailStr`, `HttpUrl`, `SecretStr`, `Json`, `PyObject`, `Color`...) |
| `findCustomTypes(node)` | Classes with `__get_validators__` or `__modify_schema__`: `name`, `hooks` |
| `findErrorUses(node)` | `ValidationError([...], model=M)` (`construct`), `ErrorWrapper(exc, loc=)` (`wrapper`), subclasses of `PydanticValueError`/`PydanticTypeError` (`errorClass`, with `codeNode`, `messageTemplateNode`) and `except ValidationError` (`catch`) |
| `findImports(node)` / `findApiUses(node)` / `apiOf(node)` | Imports of Pydantic modules, every expression that names a Pydantic API, and the `{ module, name }` an expression is |
| `staticValue(node)` | The Python value a literal or module-level constant holds, or `undefined` |
| `requirementsIn(dir, name)` / `allRequirements(name)` / `requirementsOf(path, name)` | Where a project declares a package: `file`, `line`, `text`, `specifier`, `extras`, `pinned`, `major` |
