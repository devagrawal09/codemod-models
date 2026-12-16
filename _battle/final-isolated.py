"""Probe the artifact at its build path and relocated, without the build checkout."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

work, output, probe, urls, log = (Path(arg).resolve() for arg in sys.argv[1:6])
docker = Path(sys.argv[6]).read_text() if len(sys.argv) > 6 else None
assert work.name.endswith("-final-isolation-build"), work
assert (work / ".git").is_dir(), work
assert output.name == ".output" and output.is_relative_to(work), output
env = dict(os.environ)
env.pop("NODE_PATH", None)


def no_ancestor_deps(cwd):
    for parent in (cwd, *cwd.parents):
        node_modules = parent / "node_modules"
        assert not node_modules.exists() and not node_modules.is_symlink(), node_modules


with tempfile.TemporaryDirectory(prefix="next-start-output-only-") as name:
    temp = Path(name).resolve()
    no_ancestor_deps(temp)
    cwd = temp
    entry = ".output/server/index.mjs"
    artifact = cwd / Path(entry).parent.parent
    if docker:
        runner = docker.split("FROM base AS runner\n", 1)[1]
        copy = next(line for line in runner.splitlines() if line.startswith("COPY ")).split()
        assert copy == ["COPY", "--from=build", "/app/apps/site/.output", "./apps/site/.output"], copy
        entry = json.loads(next(line[4:] for line in runner.splitlines() if line.startswith("CMD ")))[1]
        image_app = temp / "app"  # inherited WORKDIR from base at COPY
        artifact = image_app / copy[-1]
        workdir = next((line.split()[1] for line in runner.splitlines() if line.startswith("WORKDIR ")), "/app")
        assert workdir in ("/app", "/app/apps/site"), workdir
        cwd = temp / workdir.lstrip("/")
        assert (cwd / entry).resolve() == artifact / "server/index.mjs", entry
    shutil.copytree(output, artifact, symlinks=True)
    symlinks = [
        {"path": str(path.relative_to(artifact)), "target": os.readlink(path),
         "escapes": not path.resolve().is_relative_to(artifact)}
        for path in artifact.rglob("*") if path.is_symlink()
    ]
    log.with_suffix(".isolation.json").write_text(json.dumps({
        "cwd": str(cwd), "entry": entry, "onlyEntry": sorted(p.name for p in artifact.parent.iterdir()), "ancestorNodeModules": False,
        "buildCheckoutRemovedBeforeBoot": True, "symlinks": symlinks,
    }, indent=2) + "\n")
    # Reproduce build and runner stages using the same absolute location. Keep
    # only the path leading to .output, even for a nested workspace app.
    kept = output
    while kept != work:
        for sibling in kept.parent.iterdir():
            if sibling == kept:
                continue
            if sibling.is_dir() and not sibling.is_symlink():
                shutil.rmtree(sibling)
            else:
                sibling.unlink()
        kept = kept.parent
    assert sorted(p.name for p in output.parent.iterdir()) == [".output"]
    no_ancestor_deps(output.parent)
    same_log = log.with_name(log.name.replace("output-only", "output-only-same-path"))
    same_log.with_suffix(".isolation.json").write_text(json.dumps({
        "cwd": str(output.parent), "entry": ".output/server/index.mjs",
        "onlyEntry": [".output"], "sameAbsoluteBuildPath": True, "ancestorNodeModules": False,
    }, indent=2) + "\n")
    assert not any(s["escapes"] and (output / s["path"]).exists() for s in symlinks), symlinks
    subprocess.run([sys.executable, probe, same_log, urls, "node", ".output/server/index.mjs"],
                   cwd=output.parent, env=env, check=True)
    shutil.rmtree(work)
    # An absolute or outbound artifact link must never pick up modules from the build.
    assert not any(s["escapes"] and (artifact / s["path"]).exists() for s in symlinks), symlinks
    subprocess.run([sys.executable, probe, log, urls, "node", entry],
                   cwd=cwd, env=env, check=True)
    if docker and cwd != image_app:
        parent_log = log.with_name(log.name.replace("output-only", "output-only-parent-cwd"))
        subprocess.run([sys.executable, probe, parent_log, urls, "node", "apps/site/.output/server/index.mjs"],
                       cwd=image_app, env=env, check=True)
