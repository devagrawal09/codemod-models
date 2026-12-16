import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

work, artifact, urls, log = (Path(arg).resolve() for arg in sys.argv[1:])
assert work.name.endswith("-next-standalone") and artifact.is_relative_to(work)
assert artifact.is_dir(), artifact
env = dict(os.environ, PROBE_TIMEOUT="50", HOSTNAME="127.0.0.1", PROBE_REQUIRE_NEXT_LOOPBACK="1")
env.pop("NODE_PATH", None)
with tempfile.TemporaryDirectory(prefix="real-next-standalone-") as name:
    temp = Path(name).resolve()
    assert not any((path / "node_modules").exists() for path in (temp, *temp.parents))
    standalone = temp / "standalone"
    shutil.copytree(artifact, standalone, symlinks=True)
    entries = [standalone / "server.js", standalone / "apps/site/server.js"]
    entry = next(p for p in entries if p.is_file())
    with Path(f"{log}-artifact.txt").open("w") as out:
        for path in sorted(standalone.rglob("*")):
            relative = str(path.relative_to(standalone))
            if ("/typescript/lib/" in relative or relative.startswith("content/") or relative.endswith("server.js")
                or relative.startswith(("apps/site/pages/", "pages/")) and path.suffix in (".md", ".mdx")):
                print(relative, file=out)
    shutil.rmtree(work)
    subprocess.run([sys.executable, str(Path(__file__).with_name("probe.py").resolve()),
                    f"{log}.http.jsonl", urls, "node", entry], cwd=entry.parent, env=env, check=True)
