# @codemod-models/pydantic-1-to-2

Moves Python code from Pydantic 1 to Pydantic 2 with no AI and no human steps where the code can be shown safe, keeping Pydantic 1's behaviour where Pydantic 2 changed it. It reads Pydantic 1 with [`@codemod-models/pydantic-1`](../1), rewrites what Pydantic 2 moved, removed or changed, then lets [`@codemod-models/pydantic-2`](../2) move the result off what Pydantic 2 only deprecates, and bumps the manifests. Everything it can't rewrite comes back as `leftForYou`, one line per place, with what to do.

```sh
codemod workflow run -w workflow.ts -t path/to/project
```

## Steps

1. **Find projects on Pydantic 1**: directories whose `requirements*.txt`/`.in`, `pyproject.toml`, `setup.py`, `setup.cfg` or `Pipfile` declare pydantic 1. A nested project on another major is left alone.
2. **Rewrite Pydantic 1 APIs** (`migrate(root)`):

| Pydantic 1 | Pydantic 2 | Left for a person when |
| --- | --- | --- |
| `from pydantic import BaseSettings` | `from pydantic_settings import BaseSettings` (and pydantic-settings in the manifest) | reached as `pydantic.BaseSettings` |
| `pydantic.error_wrappers.ValidationError`, `pydantic.class_validators.validator`... | `from pydantic import ...` | |
| `GenericModel` | `BaseModel` (with `Generic[T]` as before) | |
| `PyObject`, `to_camel`, `to_lower_camel` | `ImportString`, `to_pascal`, `to_camel` | |
| `PydanticValueError` and the other error classes | `pydantic.v1.errors`, which Pydantic 2 still ships | |
| `ValidationError([ErrorWrapper(exc, loc="x")], model=M)` | `ValidationError.from_exception_data(M.__name__, [{"type": PydanticCustomError("value_error", str(exc)), "loc": ("x",), "input": None}])` | the wrappers are built elsewhere, or `loc` isn't a literal |
| `x: Optional[int]`, `x: Any` (no default, optional in Pydantic 1) | `x: Optional[int] = None`, `Field(..., default=None)` | |
| `retries = 3` (un-annotated) | `retries: int = 3` | the default isn't a literal |
| `@validator("x", always=True)` | `x: T = Field(default, validate_default=True)` | `"*"`, or the field is inherited |
| `@root_validator` (post, no `skip_on_failure`) | `@root_validator(skip_on_failure=True)` (then `model_validator(mode="after")`) | |
| `.dict(skip_defaults=True)` | `.dict(exclude_unset=True)` (then `model_dump`) | |
| `constr(regex=)`, `conlist(min_items=, max_items=)` | `pattern=`, `min_length=`, `max_length=` | the pattern has lookaround or backreferences (Pydantic 2's Rust regex rejects it when the model is defined) |
| `ConstrainedStr` and the other Constrained* classes, `__root__`, `each_item=True`, removed names | | always |

3. **Move off Pydantic 2's deprecated APIs**: `@codemod-models/pydantic-2`'s `replaceDeprecated` (`.dict()` → `model_dump()`, `class Config` → `model_config`, `@validator` → `@field_validator`...); what it can't do is listed.
4. **Bump pydantic to 2**: `>=2,<3` (`^2` in a Poetry table), the `dotenv` extra replaced by pydantic-settings, pydantic-settings added where `BaseSettings` is used. Hash-pinned lines, compiled requirements files and lockfiles are listed for regenerating.

## Helpers

`migrate(root)` returns `{ edits, manual, settings }`; `migrateFile(root)` and `findManualSteps(root)` give one part each. `bumpManifest(path, text, { settings })` returns `{ text, notes }`. `targetOf(module, name)` says where an import goes.

## Tried on

[Dispatch](https://github.com/Netflix/dispatch) at `5db6052d` (Pydantic 1.10, 690 Python files): 157 Python files and both requirements files changed in 7.8 minutes on a debug engine build, with 24 places left for a person. With its one lookahead pattern rewritten by hand, 137 of the 147 changed modules import under Pydantic 2.14; 9 of the rest fail inside blockkit 1.5.2, a dependency built on Pydantic 1, and one is an un-annotated field the migration listed.
