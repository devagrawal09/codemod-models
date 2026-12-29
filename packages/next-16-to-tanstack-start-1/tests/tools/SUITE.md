# Parallel test gate

After **every repair**, including a test-only change, run the full fresh gate
again (`npm run test:suite -- --full --fresh`). Focused reruns diagnose a
failure; they never replace the full gate on the repaired commit.

Run in this package after installing the workspace dependencies. The runner uses
Node 26+, Linux `flock`, `taskset` and (when yielding to another gate) `nice` and
`ionice`. It does not run the registry bundle test.

```sh
npm run test:suite
npm run test:suite -- --full --fresh
```

The first command checks the default tests, types, embedded files and generated
output. The full command also runs every opt-in case and the production, dev
and browser parity tools. It needs registry access, Chromium's system libraries
and a C compiler. It prepares its own pinned Playwright and Chromium shell.
Set `CHROME`, `FONT_PREFIX_TTF`, `FONT_PREFIX_POSTSCRIPT`, `FONT_BODY_TTF` and
`FONT_BODY_POSTSCRIPT` to override the installed Chromium and DejaVu defaults.
Providing the font inputs also enables the local-font Chromium case in a default
run. A full run treats missing inputs as failures.

`--plan` prints the jobs, timings and exclusions before launch. `suite-cases.tsv`
records the exact test names and the prior per-case durations used to order
jobs. Run `node tests/tools/suite-inventory.mjs --write` after changing what a
file registers; the generator discovers names and opt-ins without running
test bodies and preserves timings by name. The inventory check
detects drift even for files that are run via name filters. Raw TAP, JSON-lines
Node test results, retry results and other probe evidence are kept in the run
directory so a case can be matched against a serial run. Failed jobs run again
alone; a retry that passes is still red.

The nested cookie probes and the signed-in FormData check register inside
parents that build synthetic fixture apps. Their names are pinned separately in
`suite-children.tsv`; a successful top-level test cannot hide a missing child.

```sh
npm run test:suite -- --full --fresh --detach --state "$STATE"
npm run test:suite -- --status --state "$STATE"
npm run test:suite -- --resume --detach --state "$STATE"
```

Use an unused state directory on the work disk. The local filesystem lock
keeps two supervisors from writing the same run. The detached process continues
without a terminal. Resume a paused/interrupted run against **identical inputs**.
Once finished, `table.txt` is the combined result; delete the state directory
when you no longer need its evidence. When using Docker, run the same command
in a uniquely named detached container, mount your checkout and state directory
at stable paths, and use `docker logs` / `docker wait` for the exit status.
Point `--root-space-path` and `--work-space-path` at mounts on the corresponding
host filesystems (the container's root overlay may live on the work disk).

The runner budgets jobs by CPU, memory and available disk. `--max-jobs` is a
ceiling, not a guarantee of that concurrency. The work disk keeps 50 GiB free
and the system disk keeps 10 GiB; use `--min-work-free N` to keep more work
space. While another gate owns the machine, `--priority-gate` lowers priority,
caps CPU/job/RAM use, raises the work-disk floors and defers the timing-sensitive
lane and retries. A paused run is incomplete (exit 75): when the machine is
quiet, resume without `--priority-gate` to complete it.

Timing-sensitive server probes acquire the quiet lane only after setup and
build where possible. Once a probe asks for that lane, the supervisor stops
admitting jobs and waits for outstanding work to finish or ask for the lane
itself. It grants one probe at a time; other jobs never start during that probe.
There is no stop/resume of a running timing measurement.

On a host where you control the CPU assignment, `--quiet-cpus LIST` reserves
all siblings of at least two physical cores for one timing-sensitive job at a
time. The runner pins normal jobs off those CPUs. Memory and disk remain
shared, so the sensitive-job records include machine load and pressure at
start and finish. A red in this lane is repeated with no other jobs running;
a passing retry is reported as **flaky in lane**, still red.

Use `--quiet-lanes N` only after checking the tightest probes alone and with
the borrowed lanes busy. Extra lanes use groups of the same number of whole
cores after the ordinary initial jobs finish. `--hold-quiet ID,ID` delays those
sensitive jobs until then, so their logs can be compared against the solo
controls; `peerQuietPeak` records how many other quiet jobs were active. A
`--timings` JSON map of previous job durations balances that queue without
changing what any job executes.

When `/dev/shm` has room, the runner uses private tmpfs work directories for
the fixture apps. For a detached Docker run, use a **container-private**
`--tmpfs` mount and pass that directory to the runner's `--tmpfs DIR`.
Do not bind host `/dev/shm`; a login manager can delete the user's files
when their login ends. The `--tmpfs-budget` also limits admission when
the mount is larger. Leave room for logs and the npm cache on the work disk.
The tmpfs trees are removed on finish or orderly pause.

On tmpfs the full gate reuses read-only, per-run initial-install seeds for
eligible synthetic apps. Each fixture extracts its own writable dependencies
before it builds or migrates. Workspaces, fixture-local packages, alternate
install policies and tests of npm itself still install independently. The
codemod's own npm commands are never replaced. Use `--no-shared-installs`
to compare without the seeds. No built application persists across runs,
with or without `--fresh`; the release command records its fresh-build
intent without disabling per-run dependency seeds or the npm download cache.
If `intl/next-intl-4.3.12.tgz` already exists in the run directory, the full
gate checks its pinned integrity and reuses it instead of downloading it.

The full streaming job builds the HTTP fixture once for each framework.
Playwright is installed outside the app; the job runs the full HTTP matrix
against both builds, then the additional Chromium checks against those same
builds. The standalone HTTP-only and browser commands are still available.

For local work only, `--changed BASE` walks imports (including generated
embeds and the workflow harness) from the files changed since `BASE`.
Out-of-graph changes fall back to the entire default gate. `--case
'file.test.ts::exact test name'` is useful for debugging a single assertion.
An explicitly selected run is not a substitute for a merge gate.
