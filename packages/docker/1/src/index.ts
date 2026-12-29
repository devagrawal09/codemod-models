/** One line of a Dockerfile, or several joined by backslash continuations. Blank lines and comments are instructions too, so a file can be rebuilt from them. */
export interface Instruction {
  /** Upper-cased keyword (`FROM`, `COPY`, `RUN`); `#` for a comment and an empty string for a blank line. */
  keyword: string;
  /** The instruction on one line, continuations joined. */
  text: string;
  /** What follows the keyword. */
  args: string;
  /** First and last line in the file, 0-based. */
  start: number;
  end: number;
}

/** The instructions from one `FROM` up to the next. Instructions before the first `FROM` (global `ARG`s) are a stage without a base. */
export interface Stage {
  index: number;
  /** The image after `FROM`; null before the first `FROM`. */
  base: string | null;
  /** The name after `AS`. */
  name: string | null;
  instructions: Instruction[];
  /** A known absolute WORKDIR inherited from an earlier stage of this Dockerfile. */
  inheritedWorkdir?: string;
  /** The base stage ended in a WORKDIR that depends on variable expansion. */
  inheritedVariableWorkdir?: true;
}

export interface Dockerfile {
  lines: string[];
  instructions: Instruction[];
  stages: Stage[];
}

/** A `COPY` or `ADD`: its flags as written (`--from=builder`, `--chown=app:app`), sources and destination. */
export interface Copy {
  instruction: Instruction;
  flags: string[];
  /** The stage or image `--from` names; null for the build context. */
  from: string | null;
  sources: string[];
  destination: string;
}

/** A `CMD` or `ENTRYPOINT`: exec form (`["node", "main.js"]`) or shell form (`node main.js`). */
export interface Command {
  instruction: Instruction;
  /** The keyword as written. */
  keyword: string;
  form: "exec" | "shell";
  argv: string[];
}

export interface EnvVariable {
  name: string;
  value: string;
}

/**
 * The part of a stage that brings one built app's server into the image and starts it: the copy
 * of the build output, what goes with it, and the command. A framework's model finds its own
 * recipe in a Dockerfile as one of these, and another framework's model rewrites it.
 */
export interface ServerRecipe {
  stage: Stage;
  /** The app's directory in the repository, with a trailing slash; empty for the root. */
  app: string;
  /** The copy of the build output, and the part of its source before the app's directory. */
  output: Copy;
  sourcePrefix: string;
  /** The working directory in effect at the copy; null when the stage sets none. */
  workdir: string | null;
  /** Instructions that only the old build output needed. */
  extras: Instruction[];
  commands: Command[];
  /** A comment directly above the copy that describes the old output. */
  note: Instruction | null;
}

/** A change to one instruction: its new text (which may hold several lines), or null to drop it with the comments directly above it. */
export interface DockerEdit {
  instruction: Instruction;
  text: string | null;
}

export interface Rewritten {
  text: string;
  /** The 1-based line in `text` each kept instruction starts at. */
  lineOf(instruction: Instruction): number | null;
}

/** A whole-file change, as `commitChanges()` from `codemod/workflow` takes it. */
export type DockerfileChange = { op: "delete"; path: string } | { op: "create"; path: string; text: string };

export interface RewrittenFile extends Rewritten {
  /** The changes that replace the file with `text`; none when the edits leave it as it is. */
  changes: DockerfileChange[];
}

/** Markers that start a Docker heredoc word, not a quoted `<<` inside the instruction. */
function heredocs(args: string): { delimiter: string; stripTabs: boolean }[] {
  const words = args.matchAll(/(?:^|\s)(?:(<<-?)(?:"([^"]+)"|'([^']+)'|([A-Za-z0-9_.-]+))(?=\s|$)|(?:\\.|"[^"]*"|'[^']*'|[^\s"'\\])+)/g);
  return [...words].flatMap(([, marker, double, single, bare]) =>
    marker ? [{ delimiter: double ?? single ?? bare!, stripTabs: marker === "<<-" }] : [],
  );
}

function readInstructions(lines: string[]): Instruction[] {
  const out: Instruction[] = [];
  let escape = "\\";
  // Parser directives are only active at the top, before ordinary comments or blank lines.
  for (const line of lines) {
    const directive = /^\s*#\s*(syntax|check|escape)\s*=\s*(.*?)\s*$/i.exec(line);
    if (!directive) break;
    if (directive[1]!.toLowerCase() === "escape" && ["\\", "`"].includes(directive[2]!)) escape = directive[2]!;
  }
  // BuildKit treats a single trailing escape as a continuation, but not one
  // immediately preceded by another escape (even in a run of three).
  const continuation = escape === "\\" ? /(^|[^\\])\\[ \t]*$/ : /(^|[^`])`[ \t]*$/;
  for (let i = 0; i < lines.length; i++) {
    const start = i;
    let text = lines[i]!.replace(/\r$/, "").trimStart();
    if (text && !text.startsWith("#")) {
      while (continuation.test(text) && i + 1 < lines.length) {
        text = text.replace(continuation, "$1");
        let line: string;
        do {
          line = lines[++i]!.replace(/\r$/, "");
        } while (i + 1 < lines.length && (!line.trim() || /^\s*#/.test(line)));
        text += line;
      }
    }
    text = text.trim();
    const word = /^(#|[A-Za-z]+)/.exec(text)?.[1] ?? "";
    const keyword = word.toUpperCase();
    const args = text.slice(word.length).trim();
    if (["RUN", "COPY", "ADD"].includes(keyword)) {
      for (const { delimiter, stripTabs } of heredocs(args)) {
        while (++i < lines.length) {
          const line = lines[i]!.replace(/\r$/, "");
          if ((stripTabs ? line.replace(/^\t+/, "") : line) === delimiter) break;
        }
        if (i === lines.length) throw new Error(`Dockerfile line ${start + 1}: unterminated heredoc ${delimiter}`);
      }
    }
    out.push({ keyword, text, args, start, end: i });
  }
  return out;
}

function readStages(instructions: Instruction[]): Stage[] {
  const groups: Instruction[][] = [[]];
  for (const instruction of instructions) {
    if (instruction.keyword === "FROM") groups.push([]);
    groups.at(-1)!.push(instruction);
  }
  const stages: Stage[] = [];
  for (const group of groups.filter(group => group.length)) {
    const from = group[0]!.keyword === "FROM" ? group[0]!.args.split(/\s+/).filter((word) => !word.startsWith("--")) : null;
    const as = from ? from.findIndex((word) => word.toUpperCase() === "AS") : -1;
    const base = from?.[0] ?? null;
    const parent = base && stages.find(stage => stage.name?.toLowerCase() === base.toLowerCase());
    const inherited = parent ? effectiveWorkdir(parent, parent.instructions) : null;
    stages.push({
      index: stages.length, base, name: as > 0 ? (from![as + 1] ?? null) : null, instructions: group,
      ...(inherited?.dir ? { inheritedWorkdir: inherited.dir } : {}),
      ...(inherited?.variable ? { inheritedVariableWorkdir: true } : {}),
    });
  }
  return stages;
}

function read(text: string): Dockerfile {
  const lines = text.split("\n");
  const instructions = readInstructions(lines);
  return { lines, instructions, stages: readStages(instructions) };
}

function copyOf(instruction: Instruction): Copy | null {
  if (instruction.keyword !== "COPY" && instruction.keyword !== "ADD") return null;
  if (heredocs(instruction.args).length) return null;
  let args = instruction.args;
  const flags: string[] = [];
  while (args.startsWith("--")) {
    const flag = /^--(?:[^ \t"']|"[^"]*"|'[^']*')+/.exec(args)?.[0];
    if (!flag) return null;
    flags.push(flag);
    args = args.slice(flag.length).trimStart();
  }
  let words: string[];
  if (args.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(args);
      if (!Array.isArray(parsed) || !parsed.every(word => typeof word === "string")) return null;
      words = parsed;
    } catch {
      return null;
    }
  } else {
    if (/["'\\]/.test(args)) return null;
    words = args.split(/\s+/).filter(Boolean);
  }
  if (words.length < 2) return null;
  const from = flags.find((flag) => flag.startsWith("--from="))?.slice("--from=".length) ?? null;
  return { instruction, flags, from, sources: words.slice(0, -1), destination: words.at(-1)! };
}

function commandOf(instruction: Instruction): Command | null {
  if (instruction.keyword !== "CMD" && instruction.keyword !== "ENTRYPOINT") return null;
  const keyword = /^\w+/.exec(instruction.text)![0];
  if (instruction.args.startsWith("[")) {
    try {
      const argv: unknown = JSON.parse(instruction.args);
      if (Array.isArray(argv) && argv.every((word) => typeof word === "string")) return { instruction, keyword, form: "exec", argv };
    } catch {
      return null;
    }
    return null;
  }
  return { instruction, keyword, form: "shell", argv: instruction.args.split(/\s+/).filter(Boolean) };
}

function envOf(instruction: Instruction): EnvVariable[] {
  if (instruction.keyword !== "ENV") return [];
  if (!instruction.args.includes("=")) {
    const [name = "", ...value] = instruction.args.split(/\s+/);
    return name ? [{ name, value: value.join(" ") }] : [];
  }
  return [...instruction.args.matchAll(/([A-Za-z_][\w]*)=("[^"]*"|'[^']*'|\S*)/g)].map(([, name, value]) => ({ name: name!, value: value!.replace(/^(["'])(.*)\1$/, "$2") }));
}

function stageOf(dockerfile: Dockerfile, instruction: Instruction): Stage | null {
  return dockerfile.stages.find((stage) => stage.instructions.includes(instruction)) ?? null;
}

function workdirAt(stage: Stage, instruction: Instruction): string | null {
  const index = stage.instructions.indexOf(instruction);
  if (index < 0) return null;
  const before = stage.instructions.slice(0, index);
  return effectiveWorkdir(stage, before).dir;
}

function variableWorkdirAt(stage: Stage, instruction: Instruction): boolean {
  const index = stage.instructions.indexOf(instruction);
  return index >= 0 && effectiveWorkdir(stage, stage.instructions.slice(0, index)).variable;
}

function effectiveWorkdir(stage: Stage, instructions: readonly Instruction[]): { dir: string | null; variable: boolean } {
  let dir = stage.inheritedWorkdir ?? null;
  let variable = !!stage.inheritedVariableWorkdir;
  for (const inst of instructions) {
    if (inst.keyword !== "WORKDIR") continue;
    const next = inst.args;
    if (next.includes("$")) {
      dir = null;
      variable = true;
    } else if (next.startsWith("/")) {
      dir = next;
      variable = false;
    } else if (dir !== null) dir = joinPath(dir, next);
  }
  return { dir, variable };
}

function commentAbove(dockerfile: Dockerfile, instruction: Instruction): Instruction | null {
  const above = dockerfile.instructions[dockerfile.instructions.indexOf(instruction) - 1];
  return above?.keyword === "#" ? above : null;
}

/** An absolute container path joined with relative parts, `.` and `..` resolved. */
function joinPath(base: string, ...parts: string[]): string {
  const out: string[] = [];
  for (const part of [base, ...parts].join("/").split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return `/${out.join("/")}`;
}

function apply(dockerfile: Dockerfile, edits: readonly DockerEdit[]): Rewritten {
  const { lines, instructions } = dockerfile;
  const edited = new Map<Instruction, string | null>(edits.map((edit) => [edit.instruction, edit.text]));
  const orphanedComments = new Set<number>();
  for (const [instruction, text] of edited) {
    if (text !== null) continue;
    for (let i = instruction.start - 1; i >= 0 && /^\s*#/.test(lines[i]!); i--) {
      if (/^\s*#\s*(syntax|check|escape)\s*=/i.test(lines[i]!)) break;
      orphanedComments.add(i);
    }
  }
  const crlf = lines.length > 1 && lines.slice(0, -1).every((line) => line.endsWith("\r"));
  const out: string[] = [];
  const starts = new Map<Instruction, number>();
  for (const instruction of instructions) {
    if (edited.has(instruction)) {
      const text = edited.get(instruction);
      if (text !== null && text !== undefined) {
        out.push(...text.split("\n").map((line, i, newLines) =>
          crlf && !line.endsWith("\r") && (i < newLines.length - 1 || lines[instruction.end]!.endsWith("\r")) ? `${line}\r` : line,
        ));
      }
      continue;
    }
    if (instruction.start === instruction.end && orphanedComments.has(instruction.start)) continue;
    starts.set(instruction, out.length + 1);
    out.push(...lines.slice(instruction.start, instruction.end + 1));
  }
  return { text: out.join("\n"), lineOf: (instruction) => starts.get(instruction) ?? null };
}

function rewrite(path: string, dockerfile: Dockerfile, edits: readonly DockerEdit[]): RewrittenFile {
  const rewritten = apply(dockerfile, edits);
  const changed = rewritten.text !== dockerfile.lines.join("\n");
  return { ...rewritten, changes: changed ? [{ op: "delete", path }, { op: "create", path, text: rewritten.text }] : [] };
}

const OPTION_KEYS = new Set<string>();

/**
 * The Dockerfile model: stages and instructions as written, what `COPY`, `CMD`, `ENTRYPOINT` and
 * `ENV` say, and edits that rebuild the file. It knows nothing about any framework: a framework's
 * model describes its own image recipe with these.
 *
 * ```ts
 * const { read, copyOf, replace, rewrite } = docker();
 * const image = read(file.text);
 * const edits = image.instructions.flatMap((i) => (copyOf(i)?.from === "build" ? [replace(i, i.text.replace("build", "builder"))] : []));
 * commitChanges(rewrite(file.path, image, edits).changes);
 * ```
 */
export function docker(options: Record<string, never> = {}) {
  for (const key of Object.keys(options)) {
    if (!OPTION_KEYS.has(key)) throw new Error(`docker(): unknown option ${key}; it takes none`);
  }
  return {
    read,
    stageOf,
    copyOf,
    commandOf,
    envOf,
    workdirAt,
    variableWorkdirAt,
    commentAbove,
    joinPath,
    /** The stages with a `COPY` or `ADD` whose source `matches`: the stages that take that part of the repository or of another stage. */
    stagesCopying: (dockerfile: Dockerfile, matches: (source: string, copy: Copy) => boolean): Stage[] =>
      dockerfile.stages.filter((stage) => stage.instructions.some((i) => copyOf(i)?.sources.some((source) => matches(source, copyOf(i)!)))),
    replace: (instruction: Instruction, text: string): DockerEdit => ({ instruction, text }),
    remove: (instruction: Instruction): DockerEdit => ({ instruction, text: null }),
    /** The file with the edits made. Untouched lines are preserved verbatim. */
    apply,
    /** `apply`, with the changes that replace the file at `path` for `commitChanges()`. */
    rewrite,
  };
}

export type DockerModel = ReturnType<typeof docker>;
