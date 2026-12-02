# @codemod-models/pydantic-2

A [Pydantic](https://docs.pydantic.dev/) 2 model for jssg codemods. It reads a Python app's Pydantic 2 code as static data (models, fields with v2's required rules, `model_config`, validators, serializers, computed fields, the model API on classes and instances, `TypeAdapter`s, constrained and special types, validation errors) and moves code off the Pydantic 1 APIs that Pydantic 2 still runs but deprecates.

It is built on jssg's public APIs (`codemod/ast-grep`, `codemod/ast-edit`, `codemod/files`, `codemod/deps`), knows only Pydantic 2, and recognizes Pydantic through import bindings to `pydantic`, `pydantic_core` and `pydantic_settings`, never by bare name. `pydantic.v1` is Pydantic 1 and is never read. Call it inside a workflow step.

```ts
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { pydantic } from "@codemod-models/pydantic-2";

export default async () => {
  await step("Move off deprecated Pydantic APIs", forEachFile("**/*.py", (file) => {
    const root = parse(file).root();
    const { findDeprecated, replaceDeprecated } = pydantic();
    const left = findDeprecated(root).filter((d) => !d.fixable).map((d) => d.reason);
    commitChanges(replaceDeprecated(root));
    return left;
  }));
};
```

```python
# In
class Event(BaseModel):
    start: int
    end: int

    class Config:
        orm_mode = True
        extra = Extra.forbid

    @validator("end")
    def after_start(cls, v, values):
        if v < values["start"]:
            raise ValueError("end before start")
        return v

def export(e: Event):
    return e.dict(exclude_none=True)

# Out
class Event(BaseModel):
    start: int
    end: int

    model_config = ConfigDict(from_attributes=True, extra="forbid")

    @field_validator("end")
    @classmethod
    def after_start(cls, v, info):
        if v < info.data["start"]:
            raise ValueError("end before start")
        return v

def export(e: Event):
    return e.model_dump(exclude_none=True)
```

## Shape

- `pydantic({ checkVersion? })` is called inside a step. Each helper checks the file it is given: the nearest directory at or above it whose `requirements*.txt`/`.in`, `pyproject.toml`, `setup.py`, `setup.cfg` or `Pipfile` declares `pydantic` must install 2.x (a lockfile's installed version wins when there is exactly one). Anything else throws with the file's path; `checkVersion: false` skips the check (a migration that bumps the manifest last uses it). Unknown options throw.
- **Read helpers** return plain records `{ node, ...fields }`; node-valued fields end in `Node`.
- **Edit helpers** return `Edit[]` for `commitChanges()` or `root.commitEdits()`. They only make edits they can show are safe; `findDeprecated` gives the reason for everything else.

## Read

| Helper | Returns |
| --- | --- |
| `findModels(node)` / `modelOf(node)` / `isModel(node)` | `BaseModel`, `RootModel` and `BaseSettings` classes, directly or through workspace classes: `kind` (`model`, `root`, `settings`), `baseNodes`, `baseModelNode`, `rootTypeNode`, `generic` |
| `findFields(node)` / `fieldOf(node)` | `name`, `annotationNode`, `valueNode`, `fieldCallNode` (assigned or in `Annotated`), `defaultNode`, `defaultFactoryNode`, `required` (no default, `Optional` or not), `optional`, `alias`, `validationAlias`, `serializationAlias`, `metadataNodes` |
| `findConfigs(node)` / `optionValue(option)` | `model_config` (`ConfigDict`, `SettingsConfigDict` or a dict), class keywords and deprecated `class Config`: `kind` (`dict`, `keywords`, `class`), `exact`, `options` |
| `findValidators(node)` | `@field_validator`, `@model_validator` and the deprecated `@validator`/`@root_validator`: `api`, `kind` (`field`, `model`), `deprecated`, `mode`, `fields`, `classmethod`, `checkFields`, `always`, `eachItem`, `skipOnFailure`, `parameters`, `dynamic` |
| `findAnnotatedValidators(node)` | `AfterValidator`/`BeforeValidator`/`WrapValidator`/`PlainValidator` in `Annotated`: `mode`, `functionNode` |
| `findSerializers(node)` / `findComputedFields(node)` | `@field_serializer`/`@model_serializer` (`fields`, `mode`, `whenUsed`) and `@computed_field` (`returnTypeNode`, `property`) |
| `findModelCalls(node)` / `findUnresolvedModelCalls(node)` | The model API (`model_validate`, `model_dump`, `model_copy`, `model_json_schema`, `model_fields`... and the deprecated `dict`, `parse_obj`...) on receivers shown to be models (the class, `cls`/`self`, a constructor, a method that returns an instance, a name assigned from one, or a value typed as a model): `method`, `receiver`, `deprecated` |
| `findTypeAdapters(node)` | `TypeAdapter(T)`: `typeNode`, `nameNode`, `configNode` |
| `findConstrainedTypes(node)` | `con*()` calls and `Annotated[T, StringConstraints(...)]`/`Annotated[T, Field(gt=...)]`: `kind`, `factory`, `itemTypeNode`, `constraints` |
| `findTypeUses(node)` / `findCustomTypes(node)` | Pydantic's own types; classes with `__get_pydantic_core_schema__` (or the deprecated `__get_validators__`, flagged `deprecated`) |
| `findErrorUses(node)` | `ValidationError.from_exception_data` (`construct`), `PydanticCustomError`/`PydanticKnownError` (`customError`), error subclasses, `except ValidationError` (`catch`) |
| `findImports(node)` / `findApiUses(node)` / `findCalls(node, names?)` / `apiOf(node)` / `staticValue(node)` | Imports, uses and calls of Pydantic exports; literal values through module constants |

## Deprecated

`findDeprecated(node)` lists every use with `api`, `replacement`, `fixable` and `reason`; `replaceDeprecated(node)` rewrites the fixable ones and, given a file's root, drops imports nothing uses any more.

| Pydantic 1 | Pydantic 2 | Left for a person when |
| --- | --- | --- |
| `.dict()`, `.json()`, `.copy()` | `model_dump`, `model_dump_json`, `model_copy` | a keyword has no equivalent (`encoder=`, `models_as_dict=`, `copy(include=)`), `**kwargs` |
| `parse_obj`, `validate`, `construct`, `schema`, `__fields__`, `__fields_set__`, `update_forward_refs()` | `model_validate`, `model_construct`, `model_json_schema`, `model_fields`, `model_fields_set`, `model_rebuild` | `update_forward_refs(**ns)` |
| `from_orm(x)` | `model_validate(x, from_attributes=True)` | passed around uncalled |
| `parse_raw(s)`, `parse_file(p)` | `model_validate_json(s)`, `model_validate_json(Path(p).read_text())` | `content_type=`, `proto=`... |
| `schema_json(...)` | `json.dumps(model_json_schema(...), ...)` | uncalled |
| `@validator` | `@field_validator` + `@classmethod`, `pre` → `mode="before"`, `values` → `info.data`, `field.name` → `info.field_name` | `always`, `each_item`, `config`, `**kwargs` |
| `@root_validator(pre=True)` | `@model_validator(mode="before")` + `@classmethod` | |
| `@root_validator(skip_on_failure=True)` | `@model_validator(mode="after")` on `self`, `values["x"]`/`values.get("x")` → `self.x` | it writes to `values`, passes it on, uses `cls` |
| `class Config` | `model_config = ConfigDict(...)` (`SettingsConfigDict` on settings), renamed keys, `Extra.x` → `"x"`, `allow_mutation` → `frozen` | methods (`schema_extra`), removed keys, foreign bases, `model_config` already set |
| `Extra.forbid` | `"forbid"` | |
| `Field(min_items=, max_items=, regex=, allow_mutation=)` | `min_length`, `max_length`, `pattern`, `frozen` | `const`, `unique_items`, `include`, `env` on settings |
| `Field(example=...)` and other extra keywords | `json_schema_extra={...}` | `json_schema_extra` set to a non-dict |
| `parse_obj_as`, `parse_raw_as`, `parse_file_as`, `schema_of`, `schema_json_of` | `TypeAdapter(T).validate_python/validate_json/json_schema` | keywords with no equivalent |
| `validate_arguments`, `pydantic_encoder` | `validate_call`, `pydantic_core.to_jsonable_python` | |
| `json_encoders`, `__get_validators__`, `pydantic.color.Color` | | always (listed) |
