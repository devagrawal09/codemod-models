// Run the configured Prettier unchanged. Only its Tailwind plugin's missing
// stylesheet is recoverable; bad formatter configs, syntax, and process
// failures still stop the same finalize step. No app/build modules are loaded.
export const FORMAT_WRITTEN_PRETTIER = String.raw`
const { spawnSync } = require("node:child_process");
const [, bin, ...files] = process.argv;
function run(paths) {
  return spawnSync(bin, ["--write", ...paths], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
}
function output(result) {
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
}
function skippedStylesheets(result) {
  if (result.error || result.signal || result.status !== 2) return null;
  const lines = (result.stderr || "").replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, "").split(/\r?\n/);
  const expected = new Set(files);
  const errors = [];
  let current = null;
  for (const line of lines) {
    if (!line.startsWith("[error] ")) {
      if (current && /^ +at /.test(line)) current.stack.push(line);
      continue;
    }
    if (/^\[error\] +at /.test(line)) {
      if (!current) return null;
      current.stack.push(line);
      continue;
    }
    const diagnostic = line.slice("[error] ".length);
    // A colon in a filename isn't a separator unless it gives an exact
    // written path. Other error classes/config failures remain fatal.
    const match = /^(.*?): (?:(?:Error: )?)(?:Can't|Cannot) resolve\s+['"][^'"\r\n]+\.css['"]\s+in\s+['"]/.exec(diagnostic);
    if (!match || !expected.delete(match[1])) return null;
    current = {path: match[1], reason: diagnostic.slice(match[1].length + 2).slice(0, 700), stack: []};
    errors.push(current);
  }
  if (!errors.length || errors.some(error => !error.stack.some(line =>
    /(?:^|[\\/@])prettier-plugin-tailwindcss[/\\]/.test(line)))) return null;
  return errors.map(({path, reason}) => ({path, reason}));
}
function abort(result) {
  output(result);
  if (result.error || result.signal) console.error(result.error?.message || "Prettier terminated with " + result.signal);
  process.exit(result.status || 1);
}
function report(skipped) {
  console.log("NEXT_PRETTIER_RESULT=" + JSON.stringify({ formatter: "prettier", formatted: skipped.length < files.length, skipped }));
}
const batch = run(files);
if (!batch.error && !batch.signal && batch.status === 0) {
  output(batch);
  report([]);
} else {
  // Prettier 3 continues formatting the remaining paths after reporting
  // a per-file error. Every non-stack error must belong to an exact failed
  // stylesheet lookup; e.g. a syntax error alongside it is still fatal.
  const skipped = skippedStylesheets(batch);
  if (!skipped) abort(batch);
  if (batch.stdout) process.stdout.write(batch.stdout);
  for (const item of skipped) console.warn("Prettier skipped " + item.path + " (Tailwind stylesheet unavailable): " + item.reason);
  report(skipped);
}
`;

export function prettierFormatOutcome(stdout: string) {
  const prefix = "NEXT_PRETTIER_RESULT=";
  const line = stdout.split("\n").findLast(value => value.startsWith(prefix));
  if (!line) throw new Error("Prettier reported no format outcome");
  return JSON.parse(line.slice(prefix.length)) as {
    formatter: "prettier";
    formatted: boolean;
    skipped: { path: string; reason: string }[];
  };
}
