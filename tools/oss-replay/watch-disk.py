"""Guard an owned command and its descendants; leave other services alone."""
import os
import shutil
import signal
import subprocess
import sys
import time

seconds, *command = sys.argv[1:]
deadline = time.monotonic() + int(seconds)


def below_reserve():
    return shutil.disk_usage("/").free < 22 * 1024**3


if below_reserve():
    sys.exit(22)
child = subprocess.Popen(command, start_new_session=True)
while True:
    try:
        sys.exit(child.wait(timeout=1))
    except subprocess.TimeoutExpired:
        code = 22 if below_reserve() else 124 if time.monotonic() >= deadline else 0
        if not code:
            continue
        print(f"stopping owned command group {child.pid} (disk guard or timeout: {code})", file=sys.stderr)
        try:
            os.killpg(child.pid, signal.SIGTERM)
            time.sleep(1)
            os.killpg(child.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        child.wait()
        sys.exit(code)
