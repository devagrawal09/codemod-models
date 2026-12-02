import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import { runWorkflow } from "codemod/testing";

const workflow = fileURLToPath(new URL("../workflow.ts", import.meta.url));

const target = {
  "requirements.txt": "pydantic==1.10.21\nfastapi==0.100.0\n",
  "app/models.py": `from typing import Optional
from pydantic import BaseModel, BaseSettings, validator


class Settings(BaseSettings):
    debug = False

    class Config:
        env_prefix = "APP_"


class User(BaseModel):
    name: str
    nick: Optional[str]

    class Config:
        orm_mode = True

    @validator("name")
    def strip(cls, v):
        return v.strip()


def export(u: User):
    return u.dict(exclude_none=True)
`,
  "app/legacy.py": `from pydantic import BaseModel


class Tags(BaseModel):
    __root__: list[str]
`,
  "other/requirements.txt": "pydantic==2.9.2\n",
  "other/a.py": `from pydantic import BaseModel\n\nclass A(BaseModel):\n    x: int\n\nprint(A(x=1).dict())\n`,
};

test("the workflow migrates Pydantic 1 projects to Pydantic 2 and bumps pydantic", async () => {
  const r = await runWorkflow(workflow, { host: "quickjs", target });
  assert.deepEqual(r.changes, {
    "requirements.txt": "pydantic>=2,<3\npydantic-settings>=2,<3\nfastapi==0.100.0\n",
    "app/models.py": `from typing import Optional
from pydantic import BaseModel, field_validator, ConfigDict
from pydantic_settings import BaseSettings
from pydantic_settings import SettingsConfigDict


class Settings(BaseSettings):
    debug: bool = False

    model_config = SettingsConfigDict(env_prefix="APP_")


class User(BaseModel):
    name: str
    nick: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)

    @field_validator("name")
    @classmethod
    def strip(cls, v):
        return v.strip()


def export(u: User):
    return u.model_dump(exclude_none=True)
`,
  });
});

test("the workflow returns what it leaves for a person", async () => {
  const r = await runWorkflow(workflow, { host: "quickjs", target });
  assert.deepEqual((r.output as { leftForYou: string[] }).leftForYou, [
    "app/legacy.py:5: __root__: Pydantic 2 has RootModel: `class X(RootModel[T])`, with `.root` in place of `.__root__`",
  ]);
});
