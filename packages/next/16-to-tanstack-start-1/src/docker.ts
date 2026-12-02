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

/**
 * The Dockerfile rewritten for Start's .output, or null when it doesn't copy
 * `<app>/.next/standalone`. `appDir` is the app's directory relative to the
 * repository root, which the Dockerfile's paths are assumed to follow.
 */
export function migrateDockerfile(text: string, appDir: string): { text: string; flagged: { line: number; why: string }[] } | null {
  const lines = text.split("\n");
  const all = instructions(lines);
  const app = appDir === "." ? "" : `${appDir}/`;
  const standalone = new RegExp(`^COPY\\s+(--\\S+\\s+)*(\\S*?)${escape(app)}\\.next/standalone/?\\s+(\\S+)$`, "i");
  const copy = all.find((i) => standalone.test(i.text));
  if (!copy) return null;
  const [, flags = "", prefix] = copy.text.match(standalone)!;
  const dest = copy.text.match(standalone)![3]!.replace(/\/$/, "");
  // The standalone tree mirrors the repository from the copy's destination; .output sits in the app's directory.
  const output = `${dest === "." ? "." : dest}/${app}.output`;
  const outputPath = output.replace(/^\.\//, "");
  // Next.js's standalone server.js changes to the app's directory, so process.cwd() reads (public/,
  // assets/) find the files copied there. Start's server doesn't: run it from that directory instead.
  const stageStart = all.findLastIndex((i, n) => n <= all.indexOf(copy) && /^FROM\s/i.test(i.text));
  const workdir = all
    .slice(stageStart, all.indexOf(copy))
    .filter((i) => /^WORKDIR\s/i.test(i.text))
    .at(-1)
    ?.text.replace(/^WORKDIR\s+/i, "")
    .replace(/\/$/, "");
  const appWorkdir = workdir?.startsWith("/") ? join(workdir, dest, app) : null;
  const replaced = new Map<number, string | null>();
  const drop = (i: Instruction) => replaced.set(i.start, null);
  for (const instruction of all) {
    const t = instruction.text;
    if (instruction === copy) {
      replaced.set(instruction.start, `COPY ${flags}${prefix}${app}.output ${output}`.replace(/\s+/g, " "));
    } else if (/^RUN\s+ln\s+-s\s+\S*node_modules\/next\s+\S*node_modules\/next\b/.test(t)) {
      // pnpm keeps next out of the root node_modules, where the standalone trace looks for it.
      drop(instruction);
    } else if (new RegExp(`^COPY\\s+(--\\S+\\s+)*\\S*${escape(app)}\\.next/static/?\\s+\\S+$`, "i").test(t)) {
      drop(instruction);
    } else if (new RegExp(`^RUN\\s+mkdir\\s+-p\\s+\\S*${escape(app)}\\.next(/cache)?\\b`).test(t)) {
      // The image cache directory; a chown on the same line goes with it.
      drop(instruction);
    } else if (/^ENV\s+NEXT_TELEMETRY_DISABLED(=\S+|\s+\S+)$/.test(t)) {
      drop(instruction);
    } else if (/^CMD\s+\[\s*"node"\s*,\s*"[^"]*server\.js"\s*\]$/.test(t)) {
      replaced.set(
        instruction.start,
        appWorkdir && appWorkdir === join(workdir!)
          ? `CMD ["node", ".output/server/index.mjs"]`
          : appWorkdir
          ? `# Next.js's server ran from the app's directory; process.cwd() reads expect it.\nWORKDIR ${appWorkdir}\nCMD ["node", ".output/server/index.mjs"]`
          : `CMD ["node", "${outputPath}/server/index.mjs"]`,
      );
    }
  }
  // A comment directly above the standalone copy describes Next.js's output.
  if (/^\s*#.*standalone/i.test(lines[copy.start - 1] ?? "")) {
    replaced.set(copy.start - 1, "# Copy Start's server build: .output holds the server and the dependencies it traced");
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
    if (/(^|\s|\/)\.next\b|\bnext\s+(start|build|dev)\b|\bserver\.js\b/.test(instruction.text) && !/^\s*#/.test(instruction.text)) {
      flagged.push({ line: at, why: "still refers to Next.js's build output or CLI" });
    }
  }
  return { text: out.join("\n"), flagged };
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
