// Dockerfiles that build the app with Next.js's standalone output. jssg has no
// Dockerfile parser, so this works on lines: instructions are read whole
// (backslash continuations joined) and only the ones Next.js's documented
// standalone recipe uses are rewritten. Anything else that still names .next
// or `next start` is left as it is and flagged with its line.

import type { Flag } from "./assets.ts";

interface Instruction {
  /** First and last line, 0-based, of the instruction in the file. */
  start: number;
  end: number;
  text: string;
}

function instructions(lines: string[]): Instruction[] {
  const out: Instruction[] = [];
  for (let i = 0; i < lines.length; i++) {
    const start = i;
    let text = lines[i]!;
    while (/\\\s*$/.test(lines[i]!) && i + 1 < lines.length) text = `${text.replace(/\\\s*$/, "")} ${lines[++i]!.trim()}`;
    out.push({ start, end: i, text: text.trim() });
  }
  return out;
}

/** An absolute path joined with relative parts, `.` and `..` resolved. */
function join(base: string, ...parts: string[]): string {
  const out: string[] = [];
  for (const part of [base, ...parts].join("/").split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return `/${out.join("/")}`;
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The instructions of each build stage: from one FROM up to the next. Lines before the first FROM (global ARGs) are a stage of their own. */
function stages(all: Instruction[]): Instruction[][] {
  const out: Instruction[][] = [[]];
  for (const instruction of all) {
    if (/^FROM\s/i.test(instruction.text)) out.push([]);
    out.at(-1)!.push(instruction);
  }
  return out.filter((stage) => stage.length);
}

/**
 * The Dockerfile rewritten for Start's .output, or null when it doesn't copy
 * `<app>/.next/standalone`. `appDir` is the app's directory relative to the
 * repository root, which the Dockerfile's paths are assumed to follow. Only the
 * stage that copies the standalone build is rewritten; the other stages (the
 * build, a base image) are left as they are, and a line in them that still
 * names Next.js's output is flagged.
 */
export function migrateDockerfile(text: string, appDir: string): { text: string; flagged: { line: number; why: string }[] } | null {
  const lines = text.split("\n");
  const all = instructions(lines);
  const app = appDir === "." ? "" : `${appDir}/`;
  // Flags (--from, --chown, --chmod, --link) are kept as written, in order.
  const standalone = new RegExp(`^COPY\\s+((?:--\\S+\\s+)*)(\\S*?)${escape(app)}\\.next/standalone/?\\s+(\\S+)$`, "i");
  if (!all.some((i) => standalone.test(i.text))) return null;
  const replaced = new Map<number, string | null>();
  const ambiguous = new Map<number, string>();
  for (const stage of stages(all)) {
    const copies = stage.filter((i) => standalone.test(i.text));
    if (copies.length > 1) {
      for (const copy of copies) ambiguous.set(copy.start, "copies Next.js's standalone build more than once in one stage, so the migration left the stage as it is");
      continue;
    }
    if (copies.length === 1) rewriteStage(stage, copies[0]!, standalone, app, lines, replaced);
  }
  // A comment directly above a dropped instruction is about it.
  const comments = new Set<number>();
  for (const [start, line] of replaced) {
    if (line !== null) continue;
    for (let i = start - 1; i >= 0 && /^\s*#/.test(lines[i]!); i--) comments.add(i);
  }
  const out: string[] = [];
  const flagged: { line: number; why: string }[] = [];
  for (const instruction of all) {
    if (replaced.has(instruction.start)) {
      const line = replaced.get(instruction.start);
      if (line !== null && line !== undefined) out.push(...line.split("\n"));
      continue;
    }
    if (instruction.start === instruction.end && comments.has(instruction.start)) continue;
    // Keep one blank line where a dropped instruction sat between two.
    if (!instruction.text && !out.at(-1)?.trim()) continue;
    const at = out.length + 1;
    out.push(...lines.slice(instruction.start, instruction.end + 1));
    const why = ambiguous.get(instruction.start);
    if (why) flagged.push({ line: at, why });
    else if (/(^|\s|\/)\.next\b|\bnext\s+(start|build|dev)\b|\bserver\.js\b/.test(instruction.text) && !/^\s*#/.test(instruction.text)) {
      flagged.push({ line: at, why: "still refers to Next.js's build output or CLI" });
    }
  }
  return { text: out.join("\n"), flagged };
}

/**
 * Rewrites the stage that copies `<app>/.next/standalone` (its instructions only): the copy
 * becomes one of `<app>/.output`, and the rest of Next.js's recipe in that stage goes.
 * `replaced` maps an instruction's first line to its new text, or null to drop it.
 */
function rewriteStage(stage: Instruction[], copy: Instruction, standalone: RegExp, app: string, lines: string[], replaced: Map<number, string | null>) {
  const [, flags = "", prefix = "", rawDest = ""] = copy.text.match(standalone)!;
  const dest = rawDest.replace(/\/$/, "");
  // The standalone tree mirrors the repository from the copy's destination; .output sits in the app's directory.
  const output = `${dest === "." ? "." : dest}/${app}.output`;
  const outputPath = output.replace(/^\.\//, "");
  // Next.js's standalone server.js changes to the app's directory, so process.cwd() reads (public/,
  // assets/) find the files copied there. Start's server doesn't: run it from that directory instead.
  const workdir = stage
    .slice(0, stage.indexOf(copy))
    .filter((i) => /^WORKDIR\s/i.test(i.text))
    .at(-1)
    ?.text.replace(/^WORKDIR\s+/i, "")
    .replace(/\/$/, "");
  const appWorkdir = workdir?.startsWith("/") ? join(workdir, dest, app) : null;
  const drop = (i: Instruction) => replaced.set(i.start, null);
  const command = appWorkdir ? ".output/server/index.mjs" : `${outputPath}/server/index.mjs`;
  const moveTo = appWorkdir && appWorkdir !== join(workdir!) ? `# Next.js's server ran from the app's directory; process.cwd() reads expect it.\nWORKDIR ${appWorkdir}\n` : "";
  for (const instruction of stage) {
    const t = instruction.text;
    if (instruction === copy) {
      replaced.set(instruction.start, `COPY ${flags}${prefix}${app}.output ${output}`.replace(/\s+/g, " "));
    } else if (/^RUN\s+ln\s+-s\s+\S*node_modules\/next\s+\S*node_modules\/next\b/.test(t)) {
      // pnpm keeps next out of the root node_modules, where the standalone trace looks for it.
      drop(instruction);
    } else if (new RegExp(`^COPY\\s+(?:--\\S+\\s+)*\\S*${escape(app)}\\.next/static/?\\s+\\S+$`, "i").test(t)) {
      drop(instruction);
    } else if (new RegExp(`^RUN\\s+mkdir\\s+(-p\\s+)?\\S*${escape(app)}\\.next(/cache)?\\b`).test(t)) {
      // The image cache directory; a chown on the same line goes with it.
      drop(instruction);
    } else if (new RegExp(`^RUN\\s+chown\\s+(-R\\s+)?\\S+\\s+\\S*${escape(app)}\\.next/?$`).test(t)) {
      drop(instruction);
    } else if (/^ENV\s+NEXT_TELEMETRY_DISABLED(=\S+|\s+\S+)$/.test(t)) {
      drop(instruction);
    } else if (/^(CMD|ENTRYPOINT)\s+\[\s*"node"\s*,\s*"[^"]*server\.js"\s*\]$/i.test(t)) {
      const keyword = t.match(/^\w+/)![0];
      replaced.set(instruction.start, `${moveTo}${keyword} ["node", "${command}"]`);
    } else if (/^(CMD|ENTRYPOINT)\s+node\s+\S*server\.js$/i.test(t)) {
      const keyword = t.match(/^\w+/)![0];
      replaced.set(instruction.start, `${moveTo}${keyword} node ${command}`);
    }
  }
  // A comment directly above the standalone copy describes Next.js's output.
  if (/^\s*#.*standalone/i.test(lines[copy.start - 1] ?? "")) {
    replaced.set(copy.start - 1, "# Copy Start's server build: .output holds the server and the dependencies it traced");
  }
}

/**
 * What the migration does with one Dockerfile: on the standalone recipe, its
 * new text and the lines still left; otherwise each line that names .next.
 * Null for a root Dockerfile that doesn't build this app.
 */
export function migrateDockerfileAt(path: string, text: string, appDir: string): { text?: string; flagged: Flag[] } | null {
  const app = appDir === "." || appDir === "" ? "" : `${appDir}/`;
  if (/(^|\/)node_modules\//.test(path) || (!path.startsWith(app) && !text.includes(`${app}.next`))) return null;
  const migrated = migrateDockerfile(text, appDir);
  if (migrated) {
    return {
      ...(migrated.text !== text ? { text: migrated.text } : {}),
      flagged: migrated.flagged.map((f) => ({ file: path, line: f.line, why: `${f.why} (line of the rewritten file)` })),
    };
  }
  const flagged: Flag[] = [];
  text.split("\n").forEach((line, i) => {
    if (!/^\s*#/.test(line) && /(^|\s|\/)\.next\b|\bnext\s+(start|build|dev)\b/.test(line)) {
      flagged.push({ file: path, line: i + 1, why: "uses Next.js's build output or CLI, and isn't the standalone recipe the migration rewrites" });
    }
  });
  return flagged.length ? { flagged } : null;
}
