"""The public API surface of an unpacked PyPI wheel, read statically: the package is never imported.

usage: python3 -I py-surface.py <unpacked-wheel-dir> <top-package> [--skip <dotted-prefix> ...]

Prints JSON {"package", "names", "methods"}: `names` are dotted paths from the top package
(module-level functions, classes, assignments and `from x import y` names, plus Class.member);
`methods` are the members of each class, by class name, from .py and .pyi files, and `bases` the
names of its base classes (members are inherited through them). Names with a
segment that starts with `_` and names under a --skip prefix are left out. The PyPI models' tests
check every Api path of a model against this file, committed as tests/surface.json.
"""
import ast
import json
import os
import sys

site, top = sys.argv[1], sys.argv[2]
skip = [sys.argv[i + 1] for i, a in enumerate(sys.argv) if a == "--skip"]
names, methods, bases = set(), {}, {}


def keep(name):
    return not any(s.startswith("_") for s in name.split(".")) and not any(name == p or name.startswith(p + ".") for p in skip)


root = os.path.join(site, top)
entries = [(root + ".py", "")] if os.path.isfile(root + ".py") else []
for dirpath, _, files in os.walk(root):
    for f in sorted(files):
        if f.endswith(".py") or f.endswith(".pyi"):
            entries.append((os.path.join(dirpath, f), None))
for path, _ in entries:
    rel = os.path.relpath(path, site)
    mod = rel.rsplit(".", 1)[0].replace(os.sep, ".")
    if mod.endswith(".__init__"):
        mod = mod[: -len(".__init__")]
    try:
        tree = ast.parse(open(path, encoding="utf-8").read())
    except SyntaxError:
        continue
    local = mod[len(top) + 1 :] if mod != top else ""
    prefix = f"{local}." if local else ""
    add = lambda n: names.add(n) if keep(n) else None
    if local:
        add(local)
    for node in tree.body:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            add(prefix + node.name)
        elif isinstance(node, ast.ClassDef):
            add(prefix + node.name)
            if not node.name.startswith("_"):  # a skipped module's classes still lend their members (Rust bindings' .pyi)
                ms = methods.setdefault(node.name, set())
                for b in node.bases:
                    if isinstance(b, ast.Subscript):  # Serializer[str]
                        b = b.value
                    base = b.attr if isinstance(b, ast.Attribute) else b.id if isinstance(b, ast.Name) else None
                    if base and base not in ("object", "Generic", "Protocol"):
                        bases.setdefault(node.name, set()).add(base)
                for item in node.body:
                    targets = []
                    if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)):
                        targets = [item.name]
                    elif isinstance(item, ast.Assign):
                        targets = [t.id for t in item.targets if isinstance(t, ast.Name)]
                    elif isinstance(item, ast.AnnAssign) and isinstance(item.target, ast.Name):
                        targets = [item.target.id]
                    for t in targets:
                        if not t.startswith("_") or t == "__init__":
                            ms.add(t)
                            add(f"{prefix}{node.name}.{t}")
        elif isinstance(node, ast.Assign):
            for t in node.targets:
                if isinstance(t, ast.Name):
                    add(prefix + t.id)
        elif isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name):
            add(prefix + node.target.id)
        elif isinstance(node, ast.ImportFrom):
            for a in node.names:
                add(prefix + (a.asname or a.name))
        elif isinstance(node, ast.Import):
            for a in node.names:
                add(prefix + (a.asname or a.name).split(".")[0])
print(json.dumps({"package": top, "names": sorted(names), "methods": {k: sorted(v) for k, v in sorted(methods.items()) if v}, "bases": {k: sorted(v) for k, v in sorted(bases.items())}}, indent=0))
