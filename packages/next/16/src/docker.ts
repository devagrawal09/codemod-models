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
const NAMES_NEXT = /(^|[\s/"'])\.next(?=\/|[\s"']|$)|\bnext["']?\s*,?\s*["']?(start|build|dev)\b/;
const NAMES_NEXT_SERVER = /(^|[\s/"'])\.next(?=\/|[\s"']|$)|\bnext["']?\s*,?\s*["']?(start|build|dev)\b|\bserver\.js\b/;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const appPrefix = (appDir: string) => (appDir === "." || appDir === "" ? "" : `${appDir}/`);

function standaloneCopy(instruction: Instruction, app: string): { copy: Copy; sourcePrefix: string } | null {
  const copy = instruction.keyword === "COPY" ? docker().copyOf(instruction) : null;
  if (!copy || copy.sources.length !== 1) return null;
  const source = copy.sources[0]!.replace(/\/$/, "");
  const output = `${app}.next/standalone`;
  if (!source.endsWith(output)) return null;
  const sourcePrefix = source.slice(0, -output.length);
  return sourcePrefix && !sourcePrefix.endsWith("/") ? null : { copy, sourcePrefix };
}

/** A path with `.` and `..` resolved and no trailing slash; `@workdir` stands for an unknown base. */
function normalize(path: string): string {
  const parts: string[] = [];
  for (const part of path.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return `${path.startsWith("/") ? "/" : ""}${parts.join("/")}`;
}

/**
 * Where `path` is in the image at `instruction`: as written when absolute, else against the stage's
 * WORKDIR there. A stage with no WORKDIR of its own runs in its base image's, unknown here but the
 * same for every instruction until one is set (`@workdir`). Null when a variable decides it.
 */
function inImage(stage: Stage, instruction: Instruction, path: string): string | null {
  const { workdirAt, variableWorkdirAt } = docker();
  if (path.includes("$")) return null;
  if (path.startsWith("/")) return normalize(path);
  if (variableWorkdirAt(stage, instruction)) return null;
  return normalize(`${workdirAt(stage, instruction) ?? "@workdir"}/${path}`);
}

/**
 * Whether `instruction` only serves Next.js's standalone server in the stage that copies it, so the
 * migration drops it: the `next` symlink, the `.next/static` copy from the same build output, the
 * image cache directory, NEXT_TELEMETRY_DISABLED. Paths are compared whole, in the image: the cache
 * directory is `<where the standalone copy puts the app>/.next` or `.next/cache`, a relative path
 * resolved against the WORKDIR it runs in. Anything less clear stays, and is flagged for naming .next.
 */
function isStandaloneExtra(stage: Stage, instruction: Instruction, app: string, found: { copy: Copy; sourcePrefix: string }): boolean {
  const t = instruction.text;
  if (/^RUN\s+ln\s+-s\s+\S*node_modules\/next\s+\S*node_modules\/next$/i.test(t)) return true;
  if (/^ENV\s+NEXT_TELEMETRY_DISABLED(=\S+|\s+\S+)$/i.test(t)) return true;
  const copy = instruction.keyword === "COPY" ? docker().copyOf(instruction) : null;
  if (copy)
    return copy.sources.length === 1 && copy.from === found.copy.from &&
      normalize(copy.sources[0]!) === normalize(`${found.sourcePrefix}${app}.next/static`);
  // The image cache directory: `mkdir` and `chown` of it, alone or joined with `&&`
  // (`RUN mkdir -p .next/cache && chown nextjs:nodejs .next/cache`). A RUN that does anything else stays.
  const run = /^RUN\s+(.+)$/is.exec(t)?.[1];
  const destination = inImage(stage, found.copy.instruction, found.copy.destination);
  if (run === undefined || destination === null) return false;
  const appRoot = normalize(`${destination}/${app}`);
  const cacheDirs = [`${appRoot}/.next`, `${appRoot}/.next/cache`];
  return run.split(/\s*&&\s*/).every((part) => {
    const target = /^(?:mkdir\s+(?:-p\s+)?|chown\s+(?:-R\s+)?\S+\s+)(\S+)$/i.exec(part.replace(/\s*\\\n\s*/g, " ").trim())?.[1];
    const path = target === undefined ? null : inImage(stage, instruction, target);
    return path !== null && cacheDirs.includes(path);
  });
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
    extras: stage.instructions.filter((i) => i !== copyInstruction && isStandaloneExtra(stage, i, app, found)),
    commands: stage.instructions.flatMap((i) => {
      const command = commandOf(i);
      return command && command.argv.length === 2 && command.argv[0] === "node" && /(?:^|\/)server\.js$/.test(command.argv[1]!) ? [command] : [];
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
export function getNextImage(file: string, dockerfile: Dockerfile, appDir: string): NextImage | null {
  const app = appPrefix(appDir);
  const instructions = dockerfile.instructions.filter(i => i.keyword !== "#");
  if (/(^|\/)node_modules\//.test(file) || (!file.startsWith(app) && !instructions.some(i => i.text.includes(`${app}.next`)))) return null;
  const servers: ServerRecipe[] = [];
  const suspects: NextImage["suspects"] = [];
  const ambiguous = new Set<Instruction>();
  const noCommand = new Set<Instruction>();
  const variablePaths = new Set<Instruction>();
  const { variableWorkdirAt } = docker();
  let standalone = false;
  for (const stage of dockerfile.stages) {
    const copies = stage.instructions.flatMap((i) => standaloneCopy(i, app) ?? []);
    if (copies.length) standalone = true;
    if (copies.length > 1) for (const { copy } of copies) ambiguous.add(copy.instruction);
    if (copies.length === 1) {
      const recipe = standaloneServer(dockerfile, stage, copies[0]!, app);
      if ([...recipe.output.sources, recipe.output.destination].some(path => path.includes("$")) ||
          variableWorkdirAt(stage, recipe.output.instruction) ||
          recipe.commands.some(cmd => cmd.argv[1]?.includes("$") || variableWorkdirAt(stage, cmd.instruction))) {
        variablePaths.add(recipe.output.instruction);
      } else if (recipe.commands.length) servers.push(recipe);
      else noCommand.add(recipe.output.instruction);
    }
  }
  if (!standalone) {
    const named = instructions.some(i => NAMES_NEXT.test(i.text));
    return named ? { file, dockerfile, standalone, servers, suspects } : null;
  }
  for (const instruction of dockerfile.instructions) {
    if (ambiguous.has(instruction)) suspects.push({ instruction, why: "copies Next.js's standalone build more than once in one stage, so the migration left the stage as it is" });
    else if (variablePaths.has(instruction)) suspects.push({ instruction, why: "standalone recipe uses a variable-dependent path; the migration left the stage as it is" });
    else if (noCommand.has(instruction)) suspects.push({ instruction, why: "copies Next.js's standalone build but does not start it with a recognized command in the same stage" });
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
    return image.dockerfile.instructions.flatMap(instruction => {
      const line = rewritten.lineOf(instruction);
      return instruction.keyword !== "#" && NAMES_NEXT.test(instruction.text) && line !== null
        ? [{ file: image.file, line, why: "uses Next.js's build output or CLI, and isn't the standalone recipe the migration rewrites" }] : [];
    });
  }
  const changed = rewritten.text !== image.dockerfile.lines.join("\n");
  return image.suspects.flatMap(({ instruction, why }) => {
    const line = rewritten.lineOf(instruction);
    return line === null ? [] : [{ file: image.file, line, why: changed ? `${why} (line of the rewritten file)` : why }];
  });
}
