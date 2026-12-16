import { docker, type Copy, type Dockerfile, type Instruction, type Rewritten, type ServerRecipe, type Stage } from "@codemod-models/docker-1";

/** A Dockerfile that builds or runs one Next.js app, read for Next.js's documented standalone recipe. */
export interface NextImage {
  file: string;
  dockerfile: Dockerfile;
  /** Whether any stage copies `<app>/.next/standalone`. */
  standalone: boolean;
  /** One recipe per stage that copies the standalone build exactly once. */
  servers: ServerRecipe[];
  /** Instructions that name Next.js's build output or CLI, each with why it matters if it stays. */
  suspects: { instruction: Instruction; why: string }[];
}

export interface ImageFlag {
  file: string;
  line: number;
  why: string;
}

// The CLI as a shell command (`next start`) or in exec form (`["npx", "next", "start"]`).
const NAMES_NEXT = /(^|\s|\/)\.next\b|\bnext["']?\s*,?\s*["']?(start|build|dev)\b/;
const NAMES_NEXT_SERVER = /(^|\s|\/)\.next\b|\bnext["']?\s*,?\s*["']?(start|build|dev)\b|\bserver\.js\b/;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const appPrefix = (appDir: string) => (appDir === "." || appDir === "" ? "" : `${appDir}/`);

function standaloneCopy(instruction: Instruction, app: string): { copy: Copy; sourcePrefix: string } | null {
  const copy = instruction.keyword === "COPY" ? docker().copyOf(instruction) : null;
  if (!copy || copy.sources.length !== 1) return null;
  const source = copy.sources[0]!.replace(/\/$/, "");
  const output = `${app}.next/standalone`;
  return source.endsWith(output) ? { copy, sourcePrefix: source.slice(0, -output.length) } : null;
}

function isStandaloneExtra(instruction: Instruction, app: string): boolean {
  const t = instruction.text;
  return (
    /^RUN\s+ln\s+-s\s+\S*node_modules\/next\s+\S*node_modules\/next\b/.test(t) ||
    new RegExp(`^COPY\\s+(?:--\\S+\\s+)*\\S*${escape(app)}\\.next/static/?\\s+\\S+$`, "i").test(t) ||
    new RegExp(`^RUN\\s+mkdir\\s+(-p\\s+)?\\S*${escape(app)}\\.next(/cache)?\\b`).test(t) ||
    new RegExp(`^RUN\\s+chown\\s+(-R\\s+)?\\S+\\s+\\S*${escape(app)}\\.next/?$`).test(t) ||
    /^ENV\s+NEXT_TELEMETRY_DISABLED(=\S+|\s+\S+)$/.test(t)
  );
}

function standaloneServer(dockerfile: Dockerfile, stage: Stage, found: { copy: Copy; sourcePrefix: string }, app: string): ServerRecipe {
  const { commandOf, workdirAt, commentAbove } = docker();
  const copyInstruction = found.copy.instruction;
  const note = commentAbove(dockerfile, copyInstruction);
  return {
    stage,
    app,
    output: found.copy,
    sourcePrefix: found.sourcePrefix,
    workdir: workdirAt(stage, copyInstruction),
    extras: stage.instructions.filter((i) => i !== copyInstruction && isStandaloneExtra(i, app)),
    commands: stage.instructions.flatMap((i) => {
      const command = commandOf(i);
      return command && command.argv.length === 2 && command.argv[0] === "node" && /server\.js$/.test(command.argv[1]!) ? [command] : [];
    }),
    note: note && /^\s*#.*standalone/i.test(note.text) ? note : null,
  };
}

/**
 * What a Dockerfile does with one Next.js app, or null when it has nothing to do with it: a root
 * Dockerfile that never names the app's `.next`, a file under node_modules, or one that names
 * neither Next.js's output nor its CLI. `appDir` is the app's directory in the repository, which
 * the Dockerfile's paths are assumed to follow.
 */
export function nextImage(file: string, dockerfile: Dockerfile, appDir: string): NextImage | null {
  const app = appPrefix(appDir);
  const text = dockerfile.lines.join("\n");
  if (/(^|\/)node_modules\//.test(file) || (!file.startsWith(app) && !text.includes(`${app}.next`))) return null;
  const servers: ServerRecipe[] = [];
  const suspects: NextImage["suspects"] = [];
  const ambiguous = new Set<Instruction>();
  let standalone = false;
  for (const stage of dockerfile.stages) {
    const copies = stage.instructions.flatMap((i) => standaloneCopy(i, app) ?? []);
    if (copies.length) standalone = true;
    if (copies.length > 1) for (const { copy } of copies) ambiguous.add(copy.instruction);
    if (copies.length === 1) servers.push(standaloneServer(dockerfile, stage, copies[0]!, app));
  }
  if (!standalone) {
    const named = dockerfile.lines.some((line) => !/^\s*#/.test(line) && NAMES_NEXT.test(line));
    return named ? { file, dockerfile, standalone, servers, suspects } : null;
  }
  for (const instruction of dockerfile.instructions) {
    if (ambiguous.has(instruction)) suspects.push({ instruction, why: "copies Next.js's standalone build more than once in one stage, so the migration left the stage as it is" });
    else if (NAMES_NEXT_SERVER.test(instruction.text) && instruction.keyword !== "#") suspects.push({ instruction, why: "still refers to Next.js's build output or CLI" });
  }
  return { file, dockerfile, standalone, servers, suspects };
}

/**
 * What still names Next.js once the standalone recipe was rewritten as `rewritten`, each with its
 * line there. For a Dockerfile without the recipe, every line that uses Next.js's output or CLI.
 */
export function leftInImage(image: NextImage, rewritten: Rewritten): ImageFlag[] {
  if (!image.standalone) {
    return image.dockerfile.lines.flatMap((line, i) =>
      !/^\s*#/.test(line) && NAMES_NEXT.test(line) ? [{ file: image.file, line: i + 1, why: "uses Next.js's build output or CLI, and isn't the standalone recipe the migration rewrites" }] : [],
    );
  }
  return image.suspects.flatMap(({ instruction, why }) => {
    const line = rewritten.lineOf(instruction);
    return line === null ? [] : [{ file: image.file, line, why: `${why} (line of the rewritten file)` }];
  });
}
