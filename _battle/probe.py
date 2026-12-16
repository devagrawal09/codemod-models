import concurrent.futures, json, os, re, socket, subprocess, sys, time
from html import unescape
from pathlib import Path

def probe(port, spec):
    method, path = spec.split(" ", 1) if " " in spec else ("GET", spec)
    output = subprocess.run(["curl", "-sS", "--max-time", os.environ.get("PROBE_TIMEOUT", "8"), "-X", method, f"http://127.0.0.1:{port}{path}", "-w", "\n%{http_code}\t%{content_type}\t%header{location}"], capture_output=True)
    body, _, fields = output.stdout.rpartition(b"\n")
    status, ctype, location = (fields.decode(errors="replace")+"\t\t").split("\t")[:3]
    text = body.decode(errors="replace")
    if spec in captures:
        Path(f"{out}.{re.sub(r'[^a-zA-Z0-9]+', '-', spec).strip('-')}.body").write_bytes(body)
    fp = ""
    if "json" in ctype:
        try:
            value = json.loads(text)
            fp = sorted(value.keys()) if isinstance(value, dict) else type(value).__name__
        except ValueError: fp = text[:120]
    elif "html" in ctype:
        fp = [re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", "", m))).strip()[:160] for m in re.findall(r"<(?:title|h[12])\b[^>]*>(.*?)</(?:title|h[12])>", text, re.I|re.S)][:4]
    elif not ctype.startswith("image/"):
        fp = text[:120].strip()
    return dict(url=spec, status=int(status or 0), type=ctype, location=location, fingerprint=fp, error=output.stderr.decode().strip().replace(f":{port}", ":PORT"))

out, urls, *cmd = sys.argv[1:]
capture_list = os.environ.get("PROBE_CAPTURE_URLS")
captures = set(Path(capture_list).read_text().splitlines()) if capture_list else set()
with socket.socket() as s:
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
env = dict(os.environ, HOST="127.0.0.1", HOSTNAME="127.0.0.1", PORT=str(port), NITRO_HOST="127.0.0.1", NITRO_PORT=str(port))
if os.environ.get("WRITE_PATHS_APP") == "workout-cool":
    env.update(BETTER_AUTH_URL=f"http://127.0.0.1:{port}", DATABASE_URL=os.environ["WRITE_PATHS_DATABASE_URL"])
with open(out+".server.log", "wb") as logs:
    server = subprocess.Popen([c.replace("@PORT@", str(port)) for c in cmd], env=env, stdout=logs, stderr=logs, start_new_session=True)
    try:
        for n in range(90):
            try:
                with socket.create_connection(("127.0.0.1", port), 0.25):
                    break
            except OSError:
                if server.poll() is not None: raise SystemExit(f"Exited: {server.returncode}; see {out}.server.log")
                time.sleep(1)
        else: raise SystemExit("Did not bind in 90s")
        if os.environ.get("PROBE_REQUIRE_NEXT_LOOPBACK"):
            network_pattern = re.compile(r"^\s*-\s*Network:\s*(\S+)", re.M)
            for _ in range(20):
                targets = network_pattern.findall(Path(out+".server.log").read_text(errors="replace"))
                if targets:
                    break
                time.sleep(0.15)
            if targets != [f"http://127.0.0.1:{port}"]:
                raise SystemExit(f"Refusing probes: expected one loopback bind, saw {targets!r}")
        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
            rows = list(pool.map(lambda spec: probe(port, spec), [l.strip() for l in Path(urls).read_text().splitlines() if l.strip() and not l.startswith("#")]))
        Path(out).write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in rows)+"\n")
        if write_app := os.environ.get("WRITE_PATHS_APP"):
            runner = Path(__file__).resolve().parent.parent / "tools" / "write-paths" / "browser.mjs"
            subprocess.run(["node", runner, write_app, f"http://127.0.0.1:{port}", out + ".write.jsonl"],
                           env=env, check=True)
    finally:
        try:
            os.killpg(server.pid, 15)
        except ProcessLookupError: pass
        try:
            server.wait(timeout=8)
        except subprocess.TimeoutExpired:
            os.killpg(server.pid, 9)
            server.wait()
