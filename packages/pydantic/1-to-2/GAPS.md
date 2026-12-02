# jssg gaps hit by the Pydantic 1 to 2 migration

The models' own gaps (see [`../1/GAPS.md`](../1/GAPS.md) and [`../2/GAPS.md`](../2/GAPS.md)) apply too. These are the migration's.

- **No Python manifests in `codemod/deps`.** Finding the projects on Pydantic 1 and the bump are text edits on `requirements*.txt`, `pyproject.toml`, `setup.py`, `setup.cfg` and `Pipfile`, and lockfiles (`poetry.lock`, `uv.lock`) and compiled requirements are only listed. Needed: Python manifests in `dependencies()` with `bump()`, and a way to ask for a lock refresh.
- **`ensureImport` doesn't merge into an existing `from m import` statement.** `BaseSettings` moves into a new `from pydantic_settings import BaseSettings`, and Pydantic 2's `SettingsConfigDict` then gets a second statement for the same module. The migration rewrites whole import statements itself to avoid this for its own names.
- **Workflow body rules.** A forEachFile callback can't capture a function declared in the workflow function, and the body can't use a module that imports `codemod/files` (here through the Pydantic 1 model), even for a constant; both have to move to module level or into a step.
- **Speed.** Dispatch (690 Python files) takes about 7.5 minutes on a debug engine build: 2.5 for the Pydantic 1 rewrites and 5 for Pydantic 2's deprecations, most of it in `symbols("python").definition` for import bindings and `typeOf` for receivers. Needed: a per-file import table and cheaper definition lookups.
