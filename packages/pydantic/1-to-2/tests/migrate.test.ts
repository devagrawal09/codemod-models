import { test } from "node:test";
import assert from "node:assert/strict";

import { left, rewrite } from "./harness.ts";

// ── Imports ──────────────────────────────────────────────────────────────────

test("BaseSettings moves to pydantic_settings", async () => {
  assert.equal(
    await rewrite(`from pydantic import BaseSettings, Field\n\nclass S(BaseSettings):\n    debug: bool = False\n`),
    `from pydantic import Field\nfrom pydantic_settings import BaseSettings\n\nclass S(BaseSettings):\n    debug: bool = False\n`,
  );
});

test("ValidationError moves from pydantic.error_wrappers into an existing pydantic import", async () => {
  assert.equal(
    await rewrite(`from pydantic import BaseModel\nfrom pydantic.error_wrappers import ValidationError\n`),
    `from pydantic import BaseModel, ValidationError\n`,
  );
});

test("GenericModel becomes BaseModel where it is used", async () => {
  assert.equal(
    await rewrite(`from typing import Generic, TypeVar\nfrom pydantic.generics import GenericModel\n\nT = TypeVar("T")\n\nclass Page(GenericModel, Generic[T]):\n    items: list[T]\n`),
    `from typing import Generic, TypeVar\nfrom pydantic import BaseModel\n\nT = TypeVar("T")\n\nclass Page(BaseModel, Generic[T]):\n    items: list[T]\n`,
  );
});

test("GenericModel uses an existing BaseModel import", async () => {
  assert.equal(
    await rewrite(`from pydantic import BaseModel\nfrom pydantic.generics import GenericModel\n\nclass Page(GenericModel):\n    n: int\n`),
    `from pydantic import BaseModel\n\nclass Page(BaseModel):\n    n: int\n`,
  );
});

test("PyObject becomes ImportString, keeping an alias", async () => {
  assert.equal(await rewrite(`from pydantic import PyObject as Obj\n`), `from pydantic import ImportString as Obj\n`);
});

test("Pydantic 1's error classes come from pydantic.v1", async () => {
  assert.equal(
    await rewrite(`from pydantic.errors import PydanticValueError\n\nclass Gone(PydanticValueError):\n    msg_template = "{msg}"\n`),
    `from pydantic.v1.errors import PydanticValueError\n\nclass Gone(PydanticValueError):\n    msg_template = "{msg}"\n`,
  );
});

test("names from the class_validators shim move to pydantic", async () => {
  assert.equal(await rewrite(`from pydantic.class_validators import validator\n`), `from pydantic import validator\n`);
});

test("a removed name is left for a person", async () => {
  assert.deepEqual(await left(`from pydantic import ConstrainedStr\n`), ["1: pydantic.ConstrainedStr"]);
});

test("a moved name reached through the module is left for a person", async () => {
  assert.deepEqual(await left(`import pydantic\n\nclass S(pydantic.BaseSettings):\n    x: int = 1\n`), ["3: pydantic.BaseSettings"]);
});

test("pydantic.v1 imports stay", async () => {
  const before = `from pydantic.v1 import BaseSettings\n`;
  assert.equal(await rewrite(before), before);
});

// ── ErrorWrapper ─────────────────────────────────────────────────────────────

const wrapped = `from pydantic import BaseModel\nfrom pydantic.error_wrappers import ErrorWrapper, ValidationError\n\nclass User(BaseModel):\n    name: str\n\n`;

test("ValidationError of ErrorWrappers becomes from_exception_data with the same message, location and title", async () => {
  assert.equal(
    await rewrite(`${wrapped}def fail(e):\n    raise ValidationError([ErrorWrapper(ValueError(str(e)), loc="name")], model=User)\n`),
    `from pydantic import BaseModel, ValidationError\nfrom pydantic_core import PydanticCustomError\n\nclass User(BaseModel):\n    name: str\n\ndef fail(e):\n    raise ValidationError.from_exception_data(\n        User.__name__,\n        [\n            {"type": PydanticCustomError("value_error", str(ValueError(str(e)))), "loc": ("name",), "input": None},\n        ],\n    )\n`,
  );
});

test("a list location becomes a tuple", async () => {
  const after = await rewrite(`${wrapped}err = ValidationError([ErrorWrapper(ValueError("x"), ["items", 0])], User)\n`);
  assert.match(after, /"loc": \("items", 0\)/);
});

test("an ErrorWrapper built outside the ValidationError call is left for a person", async () => {
  assert.deepEqual(await left(`${wrapped}errors = [ErrorWrapper(ValueError("x"), loc="name")]\nraise ValidationError(errors, model=User)\n`), [
    "7: ErrorWrapper",
    "8: ValidationError()",
  ]);
});

// ── Fields ───────────────────────────────────────────────────────────────────

const model = (body: string) => `from typing import Any, Optional\nfrom pydantic import BaseModel, Field\n\nclass User(BaseModel):\n${body}`;

test("an Optional field with no default gets = None, which Pydantic 1 implied", async () => {
  assert.equal(await rewrite(model(`    nick: Optional[str]\n`)), model(`    nick: Optional[str] = None\n`));
});

test("an Any field with no default gets = None", async () => {
  assert.equal(await rewrite(model(`    meta: Any\n`)), model(`    meta: Any = None\n`));
});

test("an Optional field whose Field() has no default gets default=None", async () => {
  assert.equal(await rewrite(model(`    nick: Optional[str] = Field(alias="n")\n`)), model(`    nick: Optional[str] = Field(alias="n", default=None)\n`));
});

test("an Optional field marked required with ... stays required", async () => {
  const before = model(`    nick: Optional[str] = Field(...)\n`);
  assert.equal(await rewrite(before), before);
});

test("an un-annotated field gets the annotation Pydantic 1 inferred from its literal", async () => {
  assert.equal(await rewrite(model(`    retries = 3\n    debug = False\n`)), model(`    retries: int = 3\n    debug: bool = False\n`));
});

test("an un-annotated field with a non-literal default is left for a person", async () => {
  assert.deepEqual(await left(model(`    tags = []\n`)), ["5: un-annotated field"]);
});

test("a __root__ model is left for a person", async () => {
  assert.deepEqual(await left(model(`    __root__: list[int]\n`)), ["5: __root__"]);
});

// ── Validators ───────────────────────────────────────────────────────────────

const validated = (field: string, decorator: string) =>
  `from typing import Optional\nfrom pydantic import BaseModel, validator\n\nclass User(BaseModel):\n${field}\n\n    @${decorator}\n    def fill(cls, v):\n        return v\n`;

test("always=True becomes validate_default=True on the field's default", async () => {
  assert.equal(
    await rewrite(validated(`    name: str = "x"`, `validator("name", always=True)`)),
    validated(`    name: str = Field("x", validate_default=True)`, `validator("name")`).replace("BaseModel, validator", "BaseModel, validator, Field"),
  );
});

test("always=True on an Optional field with no default becomes Field(None, validate_default=True)", async () => {
  assert.equal(
    await rewrite(validated(`    name: Optional[str]`, `validator("name", always=True)`)),
    validated(`    name: Optional[str] = Field(None, validate_default=True)`, `validator("name")`).replace("BaseModel, validator", "BaseModel, validator, Field"),
  );
});

test("always=True on every field is left for a person", async () => {
  assert.deepEqual(await left(validated(`    name: str = "x"`, `validator("*", always=True)`)), ["7: validator(always=True)"]);
});

test("a post root_validator gets skip_on_failure=True", async () => {
  const before = `from pydantic import BaseModel, root_validator\n\nclass User(BaseModel):\n    a: int\n\n    @root_validator\n    def check(cls, values):\n        return values\n`;
  assert.equal(await rewrite(before), before.replace("@root_validator\n", "@root_validator(skip_on_failure=True)\n"));
});

test("a pre root_validator is left as it is", async () => {
  const before = `from pydantic import BaseModel, root_validator\n\nclass User(BaseModel):\n    a: int\n\n    @root_validator(pre=True)\n    def check(cls, values):\n        return values\n`;
  assert.equal(await rewrite(before), before);
});

test("each_item=True is left for a person", async () => {
  assert.deepEqual(await left(validated(`    tags: list[str]`, `validator("tags", each_item=True)`)), ["7: validator(each_item=True)"]);
});

// ── Model methods ────────────────────────────────────────────────────────────

test("skip_defaults= on .dict() becomes exclude_unset=", async () => {
  const before = `from pydantic import BaseModel\n\nclass User(BaseModel):\n    a: int\n\ndef f(u: User):\n    return u.dict(skip_defaults=True)\n`;
  assert.equal(await rewrite(before), before.replace("skip_defaults", "exclude_unset"));
});

// ── Constrained types ────────────────────────────────────────────────────────

test("constr(regex=) becomes pattern=", async () => {
  assert.equal(await rewrite(`from pydantic import constr\n\nSlug = constr(regex=r"^[a-z]+$")\n`), `from pydantic import constr\n\nSlug = constr(pattern=r"^[a-z]+$")\n`);
});

test("conlist(min_items=, max_items=) becomes min_length=, max_length=", async () => {
  assert.equal(await rewrite(`from pydantic import conlist\n\nIds = conlist(int, min_items=1, max_items=9)\n`), `from pydantic import conlist\n\nIds = conlist(int, min_length=1, max_length=9)\n`);
});

test("a pattern with lookaround is left for a person", async () => {
  assert.deepEqual(await left(`from pydantic import constr\n\nName = constr(regex=r"^(?!\\s*$).+")\n`), ["3: constr(regex)"]);
});

test("a Constrained* subclass is left for a person", async () => {
  assert.deepEqual(await left(`from pydantic.types import ConstrainedStr\n\nclass Slug(ConstrainedStr):\n    max_length = 9\n`), ["1: pydantic.types.ConstrainedStr", "3: ConstrainedStr"]);
});
