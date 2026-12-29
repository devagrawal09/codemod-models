#!/usr/bin/env node
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statfsSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { availableParallelism, freemem, loadavg, totalmem } from "node:os";
import { join, resolve } from "node:path";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { fontKeys, inventory, makePlan, optKeys, pkg, root } from "./suite-plan.mjs";
import { readQuietToken } from "./quiet-probe.mjs";

const self = fileURLToPath(import.meta.url);
const argv = process.argv.slice(2);
const known = new Set(["full", "state", "resume", "detach", "status", "plan", "max-jobs", "priority-gate", "fresh",
  "work-space-path", "root-space-path", "min-work-free", "tmpfs", "tmpfs-budget", "quiet-cpus", "quiet-lanes", "hold-quiet", "timings",
  "no-shared-installs", "changed", "case", "locked", "help"]);
const switches = new Map();
while (argv.length) {
  const flag = argv.shift();
  const name = flag.replace(/^--/, "");
  assert.ok(flag.startsWith("--") && known.has(name) && !switches.has(name), `unknown or duplicate option ${flag}`);
  switches.set(name, ["state", "max-jobs", "work-space-path", "root-space-path", "min-work-free", "tmpfs", "tmpfs-budget", "quiet-cpus",
    "quiet-lanes", "hold-quiet", "timings", "changed", "case"].includes(name) ? argv.shift() : true);
  assert.ok(switches.get(name), `missing value for ${flag}`);
}
const get = (name) => switches.get(name);
if (get("help")) {
  console.log(`run-suite.mjs [--full] [--fresh] [--state DIR] [--max-jobs N] [--detach]
run-suite.mjs --state DIR --status
run-suite.mjs --state DIR --resume [--detach] [--max-jobs N]
--priority-gate   Low priority, at most 16 jobs, reserves more disk and defers the quiet lane and retries.
--plan            Print the work without creating a run.
--min-work-free N Reserve at least N GiB of work space, if higher than the default.
--tmpfs DIR       Prefer this tmpfs mount for disposable fixture work (default /dev/shm).
--tmpfs-budget N  Bound the tmpfs job and dependency seed reservations (default 48 GiB).
--quiet-cpus LIST  Reserve complete physical cores (e.g. 8-15) for one sensitive job at a time.
--quiet-lanes N    Borrow up to N total quiet lanes after the ordinary jobs finish.
--hold-quiet IDS   Wait for the borrowed lanes before these comma-separated sensitive jobs.
--timings FILE     Prior JSON job timings (id -> seconds) for longest-first ordering.
--no-shared-installs  Run fresh npm installs for every eligible fixture.
--changed BASE    Local default-test slice using transitive imports from changes since BASE.
--case FILE::NAME Run one exact default case for focused debugging.
--work-space-path and --root-space-path can point at host disk mounts when running in a container.`);
  process.exit();
}

assert.ok(Number(process.versions.node.split(".")[0]) >= 26, "suite runner needs Node 26+ (native TypeScript and complete test events)");
const GiB = 1024 ** 3;
const stamp = () => new Date().toISOString();
const logging = (...args) => console.log(stamp(), ...args);
const state = resolve(get("state") ?? join(root, ".scratch", "test-suite", stamp().replaceAll(":", "-")));
const configFile = join(state, "run.json");
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const save = (file, value) => {
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(value)}\n`, { mode: 0o600 });
  renameSync(tmp, file);
};
const pathFor = (job, n) => join(state, "results", `${job.id}.${n}.json`);
const result = (job, n = 1) => existsSync(pathFor(job, n)) ? readJson(pathFor(job, n)) : null;
const fontReady = fontKeys.every((key) => Boolean(process.env[key]));
assert.ok(!(get("changed") && get("case")) && !(get("full") && (get("changed") || get("case"))),
  "--changed and --case are local default-test selections, never full gates");
if (get("resume")) assert.ok(!["full", "fresh", "changed", "case", "no-shared-installs", "timings", "hold-quiet"].some((mode) => get(mode)),
  "a resumed run keeps its recorded test scope and freshness; choose only resource/launch options");
const selected = !get("changed") ? null : (await import("./suite-selection.mjs")).changedSelection(get("changed"));
const oneCase = get("case") ? inventory().find((row) => `${row.file}::${row.name}` === get("case")) : null;
if (get("case")) assert.ok(oneCase && !oneCase.opt, "--case must name a registered non-opt-in test");
const timings = get("timings") ? readJson(resolve(get("timings"))) : {};
assert.ok(timings && !Array.isArray(timings) && typeof timings === "object" &&
  Object.values(timings).every((sec) => Number.isFinite(sec) && sec > 0), "--timings must map job IDs to positive seconds");
const config = existsSync(configFile) && (get("resume") || get("status") || get("locked")) ? readJson(configFile)
  : { full: Boolean(get("full")), fresh: Boolean(get("fresh")), fontReady, sharedInstalls: !get("no-shared-installs"), selected, oneCase, timings,
    holdQuiet: get("hold-quiet") ? get("hold-quiet").split(",") : [] };
const plan = get("status") ? config.plan : makePlan(config);
assert.ok(plan, "no run found; point --state at an existing run");

function verdict(initial, retry) {
  if (!initial) return "pending";
  if (initial.ok) return "passed";
  if (!retry) return "failed";
  return retry.ok ? (initial.reservedQuiet ? "flaky in lane (red)" : "flaky (red)") : "failed twice";
}
function retryScope(job, first) {
  if (!job.expected || !first.tests) return job;
  const roots = first.tests.filter((test) => test.nesting === 0);
  if (JSON.stringify(roots.map((test) => test.name).sort()) !== JSON.stringify([...job.expected].sort())) return job;
  const red = new Set(roots.filter((test) => !test.passed || test.skip || test.todo).map((test) => test.name));
  for (const test of first.tests) {
    if (test.nesting === 0 || (test.passed && !test.skip && !test.todo)) continue;
    for (const parent of roots) if (test.parent === parent.name || test.parent?.startsWith(`${parent.name}.`)) red.add(parent.name);
  }
  // Missing events, fixture setup errors and failure to validate the child
  // inventory retry the whole job. Only a well-identified failing case can
  // narrow a repeat; all names still run in the initial gate.
  if (!red.size) return job;
  const quote = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return {
    ...job,
    expected: job.expected.filter((name) => red.has(name)),
    requiredChildren: job.requiredChildren.filter((row) => {
      const [parent] = row.split("\t");
      return [...red].some((name) => parent === name || parent.startsWith(`${name}.`));
    }),
    args: [...job.args.slice(0, -1).filter((arg) => !arg.startsWith("--test-name-pattern=")),
      `--test-name-pattern=^(?:${[...red].map(quote).join("|")})$`, job.args.at(-1)],
  };
}
function summary() {
  const rows = [];
  let red = 0;
  let pending = 0;
  let quietFlakes = 0;
  for (const job of plan.jobs) {
    const first = result(job);
    const retry = result(job, 2);
    const status = verdict(first, retry);
    if (!first) pending++;
    else if (!first.ok) red++;
    if (first?.reservedQuiet && !first.ok && retry?.ok) quietFlakes++;
    const note = [first?.reason, retry?.reason && `retry: ${retry.reason}`].filter(Boolean).join("; ");
    rows.push([job.id, status, first ? first.seconds.toFixed(1) : "-", retry ? retry.seconds.toFixed(1) : "-", note]);
    for (const test of first?.tests ?? []) {
      if (test.skip && job.entry === "tests/boundary-packages.test.ts" && test.name === "keeps the default boundaries when the lockfile is unreadable") {
        rows.push([`${job.entry} / ${test.name}`, "skipped", (test.ms / 1000).toFixed(1), "-", "running as root; permissions cannot make the lockfile unreadable"]);
      }
    }
  }
  for (const { id, reason } of plan.skipped) rows.push([id, "skipped", "-", "-", reason]);
  const width = Math.max("JOB".length, ...plan.jobs.map((j) => j.id.length));
  const row = ([name, status, seconds, retry, note]) => `${name.padEnd(width)}\t${status.padEnd(14)}\t${seconds.padStart(7)}\t${retry.padStart(7)}\t${note}`;
  return { red, pending, table: [
    ...(plan.selection ? [plan.selection] : []),
    row(["JOB", "RESULT", "SEC", "RETRY", "REASON"]),
    ...rows.map(row),
    `${plan.jobs.length - red - pending} passed, ${red} red, ${plan.skipped.length} planned skips, ${pending} pending`,
    ...(quietFlakes ? [`${quietFlakes} sensitive jobs failed in lane but passed alone${quietFlakes > 2 ? " — the lane was not quiet enough" : ""}`] : []),
  ].join("\n") };
}
if (get("plan")) {
  if (plan.selection) console.log(plan.selection);
  for (const job of plan.jobs) console.log(`${job.id}\t${job.sec.toFixed(1)}s\t${job.quietProbes ? "quiet-probes" : job.sensitive ? "quiet" : "parallel"}\t${job.args.join(" ")}`);
  for (const skip of plan.skipped) console.log(`${skip.id}\tskipped\t${skip.reason}`);
  process.exit();
}
if (get("status")) {
  const stateOfRun = readJson(join(state, "state.json"));
  const current = summary();
  console.log(`${stateOfRun.status}, ${stateOfRun.seconds?.toFixed(1) ?? "?"}s active wall time\n${current.table}`);
  process.exit(stateOfRun.status !== "finished" || current.pending ? 75 : current.red ? 1 : 0);
}

assert.equal(process.platform, "linux", "the resource-aware runner uses Linux process groups and flock");
const space = get("work-space-path") ?? state;
const rootSpace = get("root-space-path") ?? "/";
const guarded = Boolean(get("priority-gate"));
const configuredMax = get("max-jobs") === undefined ? 32 : Number(get("max-jobs"));
assert.ok(Number.isSafeInteger(configuredMax) && configuredMax > 0, "--max-jobs needs a positive integer");
const maxJobs = Math.min(configuredMax, guarded ? 16 : Infinity);
const rootFloor = 10;
const extraFloor = Number(get("min-work-free") ?? 0);
assert.ok(Number.isFinite(extraFloor) && extraFloor >= 0, "--min-work-free needs a nonnegative GiB");
const stopFloor = Math.max(guarded ? 55 : 50, extraFloor);
const startFloor = Math.max(guarded ? 62 : 50, extraFloor);
const cpuTotal = availableParallelism();
function cpuRange(list) {
  assert.match(list, /^\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*$/);
  const cpus = list.split(",").flatMap((range) => {
    const [from, to = from] = range.split("-").map(Number);
    assert.ok(to >= from && to - from < 4096, `invalid CPU range ${range}`);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  });
  assert.equal(new Set(cpus).size, cpus.length, "CPU ranges must not overlap");
  return cpus;
}
const cpuList = cpuRange(readFileSync("/proc/self/status", "utf8").match(/^Cpus_allowed_list:\s*([0-9,-]+)/m)[1]);
const dedicated = get("quiet-cpus") ? cpuRange(get("quiet-cpus")) : [];
assert.ok(!guarded || !dedicated.length, "quiet work is deferred while the priority gate runs");
const topology = new Set();
for (const cpu of dedicated) {
  assert.ok(cpuList.includes(cpu), `quiet CPU ${cpu} is outside the supervisor's affinity`);
  const siblings = readFileSync(`/sys/devices/system/cpu/cpu${cpu}/topology/thread_siblings_list`, "utf8").trim();
  assert.ok(cpuRange(siblings).every((sibling) => dedicated.includes(sibling)), `quiet CPU ${cpu} must reserve all SMT siblings (${siblings})`);
  topology.add(siblings);
}
assert.ok(!dedicated.length || (topology.size >= 2 && cpuList.length - dedicated.length >= 2),
  "a quiet lane needs at least two complete physical cores and two remaining CPUs for other jobs");
const cpuBudget = Math.max(1, guarded ? Math.floor(cpuTotal / 2) : cpuTotal > 4 ? cpuTotal - 2 : cpuTotal);
const cpuPool = cpuList.filter((id) => !dedicated.includes(id)).slice(-cpuBudget);
const laneLimit = Number(get("quiet-lanes") ?? 1);
assert.ok(Number.isSafeInteger(laneLimit) && laneLimit > 0 && (laneLimit === 1 || dedicated.length),
  "multiple quiet lanes need --quiet-cpus and a positive --quiet-lanes");
const holdQuiet = new Set(config.holdQuiet ?? []);
assert.ok(!holdQuiet.size || laneLimit > 1, "--hold-quiet needs extra quiet lanes");
for (const id of holdQuiet) assert.ok(plan.jobs.some((job) => job.id === id && job.sensitive), `not a sensitive job: ${id}`);
const availableCores = [];
for (const cpu of cpuPool) {
  const siblings = cpuRange(readFileSync(`/sys/devices/system/cpu/cpu${cpu}/topology/thread_siblings_list`, "utf8").trim());
  if (cpu === siblings[0] && siblings.every((sibling) => cpuPool.includes(sibling))) availableCores.push(siblings);
}
const loaned = [];
for (let i = 0; i + topology.size <= availableCores.length && loaned.length < laneLimit - 1 && topology.size; i += topology.size) {
  loaned.push(availableCores.slice(i, i + topology.size).flat());
}
assert.equal(loaned.length, laneLimit - 1, "not enough complete physical cores for the requested quiet lanes");
const tmpfs = resolve(get("tmpfs") ?? "/dev/shm");
const tmpfsBudget = Number(get("tmpfs-budget") ?? 48);
assert.ok(Number.isFinite(tmpfsBudget) && tmpfsBudget >= 0, "--tmpfs-budget needs a nonnegative GiB");
if (get("tmpfs")) assert.equal(statfsSync(tmpfs).type, 0x01021994, "--tmpfs must point at a tmpfs mount");
function fsInfo(path) {
  const { bsize, bavail } = statfsSync(path);
  return { free: bavail * bsize / GiB, dev: statSync(path).dev };
}
function memInfo() {
  const mem = readFileSync("/proc/meminfo", "utf8").match(/^MemAvailable:\s+(\d+)\s+kB/m);
  const available = mem ? Number(mem[1]) * 1024 : freemem();
  const total = totalmem();
  const used = total - available;
  const cg = (file) => existsSync(`/sys/fs/cgroup/${file}`) ? Number(readFileSync(`/sys/fs/cgroup/${file}`, "utf8").trim()) : NaN;
  const ownLimit = cg("memory.max");
  return {
    used: used / GiB, limit: (guarded ? 0.4 : 0.8) * total / GiB,
    cgroupFree: Number.isFinite(ownLimit) ? (ownLimit - cg("memory.current")) / GiB : Infinity,
  };
}
function fingerprint() {
  const git = (...args) => execFileSync("git", ["-c", "gc.auto=0", "-c", "maintenance.auto=false", ...args], { cwd: root });
  const h = createHash("sha256");
  h.update(process.version);
  h.update(git("rev-parse", "HEAD"));
  h.update(git("diff", "--binary", "HEAD", "--", "packages", "package.json", ".npmrc"));
  for (const f of git("ls-files", "--others", "--exclude-standard", "-z", "--", "packages").toString().split("\0").filter(Boolean)) {
    h.update(f).update(readFileSync(join(root, f)));
  }
  for (const f of ["package-lock.json", "node_modules/.package-lock.json", "node_modules/codemod/package.json",
    "node_modules/.bin/codemod"]) {
    const path = join(root, f);
    if (existsSync(path)) h.update(f).update(readFileSync(path));
  }
  const pathKeys = ["CODEMOD_CLI", "CODEMOD_BINARY", "CHROME", "FONT_PREFIX_TTF", "FONT_BODY_TTF"];
  for (const key of pathKeys) {
    const file = process.env[key];
    if (file && existsSync(file)) h.update(key).update(readFileSync(file));
  }
  h.update(JSON.stringify(Object.fromEntries([...fontKeys, "CODEMOD_CLI", "CODEMOD_BINARY", "PLAYWRIGHT_BROWSERS_PATH",
    "npm_config_cache", "npm_config_registry", "NODE_OPTIONS", "PATH"].map((key) => [key, process.env[key] ?? ""]))));
  return h.digest("hex");
}

function captureSeal(dir) {
  const hash = createHash("sha256");
  function walk(relative) {
    for (const entry of readdirSync(join(dir, relative), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const child = join(relative, entry.name);
      if (entry.isDirectory()) walk(child);
      else hash.update(`${child}\0`).update(readFileSync(join(dir, child))).update("\0");
    }
  }
  walk("");
  return hash.digest("hex");
}

if (!get("locked")) {
  if (get("resume")) assert.ok(existsSync(configFile), `no run at ${state}`);
  mkdirSync(state, { recursive: true, mode: 0o700 });
  assert.equal(statSync(state).mode & 0o777, 0o700, "--state must be a private (0700) directory");
  const effective = [...switches.entries()].filter(([k]) => !["detach", "state"].includes(k))
    .flatMap(([k, v]) => v === true ? [`--${k}`] : [`--${k}`, v]);
  const fd = get("detach") ? openSync(join(state, "run.log"), "a", 0o600) : null;
  const child = spawn("flock", ["--nonblock", "--no-fork", join(state, "lock"), process.execPath, self,
    ...effective, "--state", state, "--locked"], {
    detached: Boolean(get("detach")),
    stdio: fd === null ? "inherit" : ["ignore", fd, fd],
  });
  if (fd !== null) closeSync(fd);
  if (get("detach")) {
    await once(child, "spawn");
    child.unref();
    console.log(state);
  } else {
    const forward = (signal) => child.kill(signal);
    process.on("SIGINT", forward);
    process.on("SIGTERM", forward);
    const [code] = await once(child, "exit");
    process.exitCode = code ?? 1;
  }
} else {
  await supervise();
}

async function unusedPorts() {
  // Ask the kernel for free ephemeral ports; hold both so they differ. Existing
  // helpers probe their own server's readiness after releasing and binding.
  const sockets = [createServer(), createServer()];
  try {
    await Promise.all(sockets.map(async (socket) => {
      socket.listen(0, "127.0.0.1");
      await once(socket, "listening");
    }));
    return sockets.map((socket) => String(socket.address().port));
  } finally {
    await Promise.all(sockets.filter((socket) => socket.listening).map((socket) => new Promise((done) => socket.close(done))));
  }
}

function readTests(job, eventsFile) {
  const records = readFileSync(eventsFile, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse);
  const entry = join(pkg, job.entry);
  const ordinary = records.filter((event) => event.entryFile === entry);
  const summary = records.findLast((event) => event.summary)?.summary;
  const issues = [];
  for (const test of ordinary) {
    if (test.todo) issues.push(`unexpected TODO ${test.name}`);
    else if (test.skip && !(job.entry === "tests/boundary-packages.test.ts" && process.getuid() === 0
      && test.name === "keeps the default boundaries when the lockfile is unreadable")) {
      issues.push(`unexpected skip ${test.name}: ${test.skip}`);
    } else if (!test.passed) issues.push(`failed ${test.name}`);
  }
  const observed = ordinary.filter((event) => event.nesting === 0).map((event) => event.name).sort();
  const expected = [...job.expected].sort();
  if (JSON.stringify(observed) !== JSON.stringify(expected)) {
    const count = (items, name) => items.filter((value) => value === name).length;
    const mismatch = [...new Set([...expected, ...observed])].filter((name) => count(expected, name) !== count(observed, name));
    issues.push(`expected ${expected.length} cases, observed ${observed.length}; inventory mismatch: ${mismatch.slice(0, 5).join(" / ")}`);
  }
  const actualChildren = ordinary.filter((test) => test.nesting > 0).map((test) => `${test.parent}\t${test.name}`).sort();
  const expectedChildren = [...job.requiredChildren].sort();
  if (JSON.stringify(actualChildren) !== JSON.stringify(expectedChildren)) {
    const changed = [...new Set([...expectedChildren, ...actualChildren])]
      .filter((name) => expectedChildren.filter((item) => item === name).length !== actualChildren.filter((item) => item === name).length);
    issues.push(`expected ${expectedChildren.length} subtests, observed ${actualChildren.length}: ${changed.slice(0, 5).join(" / ")}`);
  }
  if (!summary || summary.tests !== ordinary.length) issues.push("missing or incomplete Node test summary");
  return { records: ordinary, issues };
}

async function supervise() {
  const start = Date.now();
  const clockFile = join(state, "state.json");
  const resumed = get("resume") ? readJson(clockFile) : null;
  const captureDir = join(state, "generated");
  if (dedicated.length) {
    execFileSync("taskset", ["-apc", cpuPool.join(","), String(process.pid)]);
    logging(`one quiet job on CPUs ${dedicated.join(",")}; other jobs on ${cpuPool.join(",")}`);
  }
  const hash = fingerprint();
  if (get("resume")) {
    assert.equal(config.fingerprint, hash, "inputs changed since the first attempt; start a new run");
    assert.deepEqual(config.plan, plan, "job plan changed since the first attempt");
    assert.ok(resumed.captureSeal && existsSync(captureDir) && resumed.captureSeal === captureSeal(captureDir),
      "cannot safely resume: the generated-code lint capture is missing, changed, or unsealed after a hard interruption");
  } else {
    assert.ok(!existsSync(configFile), "--state already has a run; choose another directory or use --resume");
    save(configFile, { ...config, fingerprint: hash, plan });
  }
  const seconds = () => (resumed?.seconds ?? 0) + (Date.now() - start) / 1000;
  for (const name of ["logs", "results", "jobs", "generated"]) mkdirSync(join(state, name), { mode: 0o700, recursive: true });
  const memory = memInfo();
  const useRam = existsSync(tmpfs) && statfsSync(tmpfs).type === 0x01021994 &&
    Math.min(fsInfo(tmpfs).free, memory.limit - memory.used, memory.cgroupFree, tmpfsBudget) >= 8;
  const tempRoot = useRam ? mkdtempSync(join(tmpfs, "test-suite-")) : join(state, "jobs");
  const seeds = useRam && config.full && config.sharedInstalls ? join(tempRoot, "install-seeds") : null;
  // Use tmpfs only when the memory budget permits. No other jobs' tmpfs files
  // are removed, and logs, generated lint inputs and the run ledger stay on disk.
  const seedBudget = seeds ? Math.min(6, tmpfsBudget / 4) : 0;
  if (seeds) mkdirSync(seeds, { mode: 0o700 });
  logging(useRam ? `tmpfs jobs (${tmpfsBudget} GiB budget${seeds ? `, ${seedBudget} GiB for shared dependency seeds` : ""})` : "disk jobs (insufficient tmpfs or RAM)");
  const active = new Map();
  let stopped = "";
  let lastBlocked = 0;
  let lendCores = false;
  const stateOfRun = (status, reason) => save(clockFile, {
    status, reason, seconds: seconds(), tempRoot, active: [...active.keys()],
    ...(status !== "running" ? { captureSeal: captureSeal(captureDir) } : {}),
  });
  const killGroup = (child, signal) => {
    if (!child?.pid) return;
    try { process.kill(-child.pid, signal); } catch (error) { if (error.code !== "ESRCH") throw error; }
  };
  const stop = (reason) => {
    if (stopped) return;
    stopped = reason;
    logging("pause:", reason);
    for (const { child } of active.values()) killGroup(child, "SIGTERM");
  };
  process.on("SIGINT", () => stop("SIGINT"));
  process.on("SIGTERM", () => stop("SIGTERM"));
  stateOfRun("running");
  let nextNumber = 0;
  const cpuNeed = (job) => Math.min(job.cpu, cpuPool.length);
  const quietCpu = (job) => dedicated.length && job.sensitive;
  function choice(job) {
    const occupied = new Set([...active.values()].flatMap(({ cpus }) => cpus));
    return quietCpu(job) ? ([dedicated, ...(lendCores ? loaned : [])].find((lane) => lane.every((id) => !occupied.has(id))) ?? [])
      : cpuPool.filter((id) => !occupied.has(id)).slice(0, cpuNeed(job));
  }
  function machineLoad() {
    const disk = fsInfo(space);
    const ram = memInfo();
    const pressure = {};
    for (const metric of ["cpu", "io", "memory"]) {
      const file = `/proc/pressure/${metric}`;
      if (existsSync(file)) pressure[metric] = readFileSync(file, "utf8").trim().replaceAll("\n", "; ");
    }
    return { load: loadavg(), workFreeGiB: disk.free, hostUsedGiB: ram.used, pressure };
  }

  async function startJob(job, attempt) {
    const key = `${job.id}.${attempt}`;
    const cpus = choice(job);
    const reserved = quietCpu(job);
    assert.ok(reserved ? cpus.length > 0 : cpus.length === cpuNeed(job));
    const current = { job, cpus, child: null, promise: null, reserved: !!reserved && attempt === 1, peerQuietPeak: 0 };
    active.set(key, current);
    const begin = Date.now();
    const prefix = `${key}-${process.pid}-${++nextNumber}`;
    const dir = mkdtempSync(join(tempRoot, `${prefix}-`));
    current.dir = dir;
    const swc = join(dir, "swc");
    mkdirSync(swc, { mode: 0o700 });
    const logPath = join(state, "logs", `${key}.log`);
    const events = join(state, "logs", `${key}.tests.jsonl`);
    const evidence = join(state, "logs", `${key}.evidence`);
    mkdirSync(evidence, { recursive: true, mode: 0o700 });
    const substitute = (text) => text.replace(/%(STATE|TEMP|EVENTS|EVIDENCE)%/g, (_, name) => ({ STATE: state, TEMP: dir, EVENTS: events, EVIDENCE: evidence })[name]);
    const outcome = { ok: false, seconds: 0,
      ...(job.sensitive || attempt === 2 ? { cpus, reservedQuiet: !!reserved && attempt === 1, loadStart: machineLoad() } : {}) };
    let timeout;
    let hardStop;
    try {
      const [nextPort, startPort] = await unusedPorts();
      if (stopped) return;
      const env = { ...process.env };
      for (const key of [...optKeys, "COOKIE_ISOLATION_ONLY", "COMMANDS", "KEEP", "NODE_TEST_CONTEXT", "NEXT_TO_START_FORMAT",
        "SUITE_INSTALL_SEEDS", "SUITE_INSTALL_SEED_GIB", "SUITE_QUIET_PATH"]) delete env[key];
      Object.assign(env, {
        TMPDIR: dir, TMP: dir, TEMP: dir, SWC_NATIVE_BINDING_CACHE: swc,
        SUITE_STATE: state, SUITE_EVIDENCE: evidence, SUITE_FRESH: config.fresh ? "1" : "0",
        NEXT_PORT: nextPort, START_PORT: startPort,
        CIRCLE_NODE_TOTAL: String(Math.min(job.cpu, cpus.length) + 1), RAYON_NUM_THREADS: String(Math.min(job.cpu, cpus.length)),
        CI: "true", NEXT_TELEMETRY_DISABLED: "1", CODEMOD_TELEMETRY_DISABLED: "1",
        npm_config_audit: "false", npm_config_fund: "false",
        PLAYWRIGHT_SKIP_BROWSER_GC: "1",
        GIT_CONFIG_COUNT: "2", GIT_CONFIG_KEY_0: "gc.auto", GIT_CONFIG_VALUE_0: "0",
        GIT_CONFIG_KEY_1: "maintenance.auto", GIT_CONFIG_VALUE_1: "false",
        NEXT_START_GENERATED_OUTPUT_DIR: join(state, "generated"),
        CODEMOD_CLI: process.env.CODEMOD_CLI ?? join(root, "node_modules/.bin/codemod"),
        CODEMOD_BINARY: process.env.CODEMOD_BINARY ?? process.env.CODEMOD_CLI ?? join(root, "node_modules/.bin/codemod"),
      }, Object.fromEntries(Object.entries(job.env ?? {}).map(([key, value]) => [key, substitute(value)])));
      if (job.nextBootstrap) delete env.CI;
      if (seeds) Object.assign(env, { SUITE_INSTALL_SEEDS: seeds, SUITE_INSTALL_SEED_GIB: String(seedBudget) });
      if (job.quietProbes && attempt === 1 && !reserved) {
        current.quiet = join(dir, "quiet-lane");
        mkdirSync(current.quiet, { mode: 0o700 });
        env.SUITE_QUIET_PATH = current.quiet;
      }
      if (job.browser) Object.assign(env, readJson(join(state, "browser.json")));
      const args = ["taskset", "-c", cpus.join(","), process.execPath, ...job.args.map(substitute)];
      if (guarded) args.unshift("nice", "-n", "15", "ionice", "-c", "3");
      const fd = openSync(logPath, "w", 0o600);
      logging("start", key, attempt === 2 ? "(alone)" : reserved ? "(reserved quiet)" : job.sensitive ? "(quiet)" : "");
      try {
        current.child = spawn(args[0], args.slice(1), { cwd: pkg, env, detached: true, stdio: ["ignore", fd, fd] });
      } finally {
        closeSync(fd);
      }
      const ended = once(current.child, "exit");
      timeout = setTimeout(() => {
        outcome.reason = "job timed out";
        killGroup(current.child, "SIGTERM");
        hardStop = setTimeout(() => killGroup(current.child, "SIGKILL"), 8000);
      }, 45 * 60 * 1000);
      const [code, signal] = await ended;
      outcome.code = code;
      if (job.expected) {
        const parsed = readTests(job, events);
        outcome.tests = parsed.records;
        if (parsed.issues.length) outcome.reason ??= parsed.issues.join("; ");
      }
      outcome.ok = code === 0 && !outcome.reason;
      if (!outcome.ok) outcome.reason ??= signal ?? `exit ${code}`;
    } catch (error) {
      outcome.reason ??= error.message;
    } finally {
      clearTimeout(timeout);
      clearTimeout(hardStop);
      if (!stopped && (!existsSync(dir) || (seeds && !existsSync(seeds)))) {
        stop("tmpfs fixture or dependency seed directory disappeared; use a private container tmpfs and resume");
      }
      // A job may fail while it still owns a server or browser process.
      killGroup(current.child, "SIGKILL");
      rmSync(dir, { recursive: true, force: true });
      if (!stopped) {
        outcome.seconds = (Date.now() - begin) / 1000;
        if (outcome.loadStart) outcome.loadEnd = machineLoad();
        if (outcome.reservedQuiet) outcome.peerQuietPeak = current.peerQuietPeak;
        save(pathFor(job, attempt), outcome);
        logging("end", key, outcome.ok ? "passed" : "failed", `${outcome.seconds.toFixed(1)}s`);
      }
      active.delete(key);
    }
  }
  function admission(job) {
    const running = [...active.values()].map(({ job }) => job);
    const sum = (key) => running.reduce((n, j) => n + j[key], 0);
    const disk = fsInfo(space);
    const system = fsInfo(rootSpace);
    const jobDisk = fsInfo(tempRoot);
    const reserved = sum("disk") + job.disk;
    // Temp builds consume a separate reservation; logs, captures and cache
    // writes still use the work disk when the app itself is on tmpfs.
    const overhead = running.reduce((n, j) => n + (j.disk >= 1 ? 0.25 : 0.05), job.disk >= 1 ? 0.25 : 0.05);
    if (disk.free <= startFloor || system.free <= rootFloor) return false;
    if (disk.free - (jobDisk.dev === disk.dev ? reserved : overhead) <= stopFloor) return false;
    if (system.free - (jobDisk.dev === system.dev ? reserved : 0) <= rootFloor) return false;
    if (useRam && (reserved + seedBudget > tmpfsBudget || jobDisk.free - reserved - seedBudget <= 1)) return false;
    const memory = memInfo();
    const ram = sum("ram") + job.ram + (useRam ? reserved + seedBudget : 0);
    return (
      active.size < maxJobs && (quietCpu(job) ? choice(job).length > 0 : choice(job).length === cpuNeed(job)) &&
      memory.used + ram < memory.limit && ram < memory.cgroupFree
    );
  }

  function unmet(job) {
    return (job.needs ?? []).filter((id) => !result({ id })?.ok && !result({ id }, 2)?.ok);
  }
  function eligible(job) {
    return unmet(job).every((id) => job.allowFailedPrerequisites && result({ id }));
  }
  function schedule(job, attempt) {
    const promise = startJob(attempt === 2 ? retryScope(job, result(job)) : job, attempt);
    active.get(`${job.id}.${attempt}`).promise = promise;
  }
  const completedFailures = new Map();
  const ordinary = plan.jobs.filter((job) => !job.sensitive && !job.allowFailedPrerequisites);
  while (!stopped) {
    if (!existsSync(tempRoot) || (seeds && !existsSync(seeds)) ||
      [...active.values()].some((entry) => entry.dir && !existsSync(entry.dir))) {
      stop("tmpfs fixture or dependency seed directory disappeared; use a private container tmpfs and resume");
      break;
    }
    const disk = fsInfo(space);
    const system = fsInfo(rootSpace);
    const memory = memInfo();
    if (disk.free <= stopFloor || system.free <= rootFloor || memory.used >= memory.limit ||
      (useRam && fsInfo(tempRoot).free <= 1)) {
      stop("resource floor reached (disk or memory)");
      break;
    }
    if (!lendCores && loaned.length && ordinary.every((job) => result(job))) {
      lendCores = true;
      logging("ordinary jobs are done; borrowing quiet lanes", loaned.map((lane) => lane.join(",")).join(" / "));
    }
    const quietNow = [...active.values()].filter((entry) => entry.reserved);
    for (const entry of quietNow) entry.peerQuietPeak = Math.max(entry.peerQuietPeak, quietNow.length - 1);
    const pending = plan.jobs.filter((job) => !result(job) && !active.has(`${job.id}.1`));
    const parallel = pending.filter((job) => (!job.sensitive || (dedicated.length || job.quietProbes) && !guarded) &&
      (!holdQuiet.has(job.id) || lendCores) && eligible(job));
    const quiet = pending.filter((job) => !dedicated.length && job.sensitive && !job.quietProbes && eligible(job));
    const retry = guarded ? [] : plan.jobs.filter((job) => {
      const first = result(job);
      return first && !first.ok && !result(job, 2) && !active.has(`${job.id}.2`) && eligible(job);
    });
    let launched = false;
    const requested = [...active].flatMap(([key, { quiet }]) => {
      if (!quiet) return [];
      const token = readQuietToken(join(quiet, "request"));
      return token ? [{ key, quiet, token, granted: token === readQuietToken(join(quiet, "grant")) }] : [];
    });
    if (requested.length) {
      // Everyone still active is either waiting for the quiet lane or has
      // already finished. Grant only one, without interrupting another test.
      if (requested.length === active.size && !requested.some((request) => request.granted)) {
        const { key, quiet, token } = requested[0];
        writeFileSync(join(quiet, "grant"), token, { mode: 0o600 });
        logging("quiet probe", key);
      }
    } else if (![...active.entries()].some(([key, { job }]) => (!dedicated.length && job.sensitive && !job.quietProbes) || key.endsWith(".2"))) {
      for (const job of parallel) {
        if (admission(job)) {
          schedule(job, 1);
          launched = true;
        }
      }
      if (!active.size && !guarded) {
        const chosen = quiet[0] ?? retry[0];
        if (chosen && admission(chosen)) {
          schedule(chosen, quiet.length ? 1 : 2);
          launched = true;
        }
      }
    }
    if (!active.size && !launched) {
      // Failed prerequisite retries do not retroactively make the first attempt green.
      for (const job of pending) {
        const failed = unmet(job).filter((id) => {
          const first = result({ id });
          const second = result({ id }, 2);
          return first && !first.ok && second;
        });
        if (failed.length) {
          save(pathFor(job, 1), { ok: false, seconds: 0, reason: `blocked by failed prerequisite: ${failed.join(", ")}` });
          completedFailures.set(job.id, failed);
        }
      }
      if (pending.some((job) => completedFailures.has(job.id))) continue;
      if (!pending.length && !retry.length) {
        if (guarded && plan.jobs.some((job) => result(job)?.ok === false && !result(job, 2))) stopped = "isolated retries deferred until the priority gate ends";
        break;
      }
      if (guarded && !parallel.length) {
        stopped = "quiet jobs and isolated retries deferred until the priority gate ends";
        break;
      }
      if (!parallel.length && !quiet.length && !retry.length) {
        stopped = "no runnable job (prerequisite cycle or incomplete prior run)";
        break;
      }
      if (Date.now() - lastBlocked > 30_000) {
        lastBlocked = Date.now();
        logging("waiting for capacity", `${disk.free.toFixed(2)} GiB work free`, `${system.free.toFixed(2)} GiB root free`);
      }
    }
    stateOfRun("running");
    await wait(750);
  }
  if (stopped && active.size) {
    const stopChildren = setTimeout(() => {
      for (const { child } of active.values()) killGroup(child, "SIGKILL");
    }, 8000);
    await Promise.allSettled([...active.values()].map(({ promise }) => promise));
    clearTimeout(stopChildren);
  }
  const final = summary();
  if (useRam) rmSync(tempRoot, { recursive: true, force: true });
  stateOfRun(stopped ? "paused" : "finished", stopped);
  const text = `${final.table}\n${seconds().toFixed(1)}s active wall time${stopped ? `; paused: ${stopped}` : ""}\n`;
  writeFileSync(join(state, "table.txt"), text);
  console.log(text);
  process.exitCode = stopped ? 75 : final.red || final.pending ? 1 : 0;
}
