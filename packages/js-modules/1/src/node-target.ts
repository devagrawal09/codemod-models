import { files } from "codemod/files";

type Version = readonly [number, number, number];
type Token = { op: string; version: Version; precision: number };
/** Where a target's Node version came from: `package.json engines.node`, `.nvmrc`, a CI file... */
export type Evidence = { source: string };
/** Node's LTS codenames (`lts/<name>` in .nvmrc and CI) and their majors. */
export const LTS_CODENAMES: Readonly<Record<string, number>> = {
  argon: 4, boron: 6, carbon: 8, dubnium: 10, erbium: 12, fermium: 14, gallium: 16, hydrogen: 18, iron: 20, jod: 22, krypton: 24,
};

function cmp(a: Version, b: Version): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}
function token(text: string): Token | null {
  const m = /^(<=|>=|<|>|=|~\s*|\^\s*)?v?((?:0|[1-9]\d*)|[xX*])(?:\.((?:0|[1-9]\d*)|[xX*]))?(?:\.((?:0|[1-9]\d*)|[xX*]))?(?:[-+][0-9A-Za-z.-]+)?$/.exec(text.trim());
  if (!m) return null;
  const pieces = m.slice(2, 5);
  const precision = pieces.findIndex(piece => !piece || /^[xX*]$/.test(piece));
  if (precision !== -1 && pieces.slice(precision + 1).some(piece => piece && /^\d+$/.test(piece))) return null;
  const version: Version = [0, 1, 2].map(i => /^\d+$/.test(pieces[i] ?? "") ? Number(pieces[i]) : 0) as unknown as Version;
  if (version.some(n => !Number.isSafeInteger(n))) return null;
  return { op: m[1]?.trim() ?? "", version, precision: precision === -1 ? 3 : precision };
}
function next(v: Version, precision: number): Version {
  return precision <= 1 ? [v[0] + 1, 0, 0] : precision === 2 ? [v[0], v[1] + 1, 0] : [v[0], v[1], v[2] + 1];
}
/**
 * Whether a Node version or semver range admits a Node below `below` (a major, or `[major, minor, patch]`):
 * `admitsNodeBelow(">=16", 18)` is true, `admitsNodeBelow("^20.11", [20, 11, 0])` false. `lts/<name>` aliases count
 * by their major. A version it can't read (`lts/*`, `node`, garbage) admits nothing.
 */
export function admitsNodeBelow(raw: string, below: number | readonly [number, number, number]): boolean {
  const bound: Version = typeof below === "number" ? [below, 0, 0] : below;
  const codename = raw.startsWith("lts/") ? LTS_CODENAMES[raw.slice(4).toLowerCase()] : undefined;
  if (codename !== undefined) return cmp([codename, 0, 0], bound) < 0;
  return raw.split("||").some(branch => {
    let lower: Version = [0, 0, 0], upper: Version = bound;
    const min = (v: Version) => { if (cmp(v, lower) > 0) lower = v; };
    const max = (v: Version) => { if (cmp(v, upper) < 0) upper = v; };
    const cleaned = branch.trim();
    const hyphen = /^(\S+)\s+-\s+(\S+)$/.exec(cleaned);
    if (hyphen) {
      const a = token(hyphen[1]), b = token(hyphen[2]);
      if (!a || !b || a.op || b.op) return false;
      min(a.version);
      if (b.precision) max(next(b.version, b.precision));
    } else {
      const chunks = cleaned.replace(/([<>=~^])\s+(?=[v\d*xX])/g, "$1").split(/\s+/);
      for (const chunk of chunks) {
        const t = token(chunk);
        if (!t) return false;
        const { op, version: v, precision: p } = t;
        if (!p) continue;
        switch (op) {
          case ">": min(next(v, p)); break;
          case ">=": min(v); break;
          case "<": max(v); break;
          case "<=": max(next(v, p)); break;
          case "~": min(v); max(next(v, Math.min(p, 2))); break;
          case "^":
            min(v);
            max(next(v, v[0] || p === 1 ? 1 : v[1] || p === 2 ? 2 : 3));
            break;
          default: min(v); max(next(v, p));
        }
      }
    }
    return cmp(lower, upper) < 0;
  });
}

/** Whether a Node version or semver range admits a Node below 18 (`lts/<name>` aliases of older releases included). */
export function admitsOldNode(raw: string): boolean {
  return admitsNodeBelow(raw, 18);
}

function read(path: string): string | undefined {
  try { return files.read(path); } catch { return undefined; }
}
function list(glob: string): string[] {
  try { return files.list(glob); } catch { return []; }
}
function scalar(text: string): string {
  return text.trim().replace(/^(['"])(.*)\1$/, "$2").trim();
}
function yamlEntries(content: string): { key: string; value: string }[] {
  const lines = content.split(/\r?\n/);
  const ret: { key: string; value: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)(?:-\s+)?(['"]?)([\w-]+)\2\s*:\s*(.*)$/.exec(lines[i]);
    if (!m) continue;
    const [, indent,, key, raw] = m;
    const value = raw.replace(/\s+#.*$/, "").trim();
    if (value) {
      if (/^[|>][-+\d]*$/.test(value)) {
        const cutoff = indent.length + (lines[i].trimStart().startsWith("- ") ? 2 : 0);
        while (i + 1 < lines.length && (!lines[i + 1].trim() ||
          (lines[i + 1].match(/^\s*/)?.[0].length ?? 0) > cutoff)) i++;
      } else if (/^\[.*\]$/.test(value)) {
        for (const item of value.slice(1, -1).split(",")) ret.push({ key, value: scalar(item) });
      } else ret.push({ key, value: scalar(value) });
      continue;
    }
    for (let j = i + 1; j < lines.length; j++) {
      if (/^\s*(?:#.*)?$/.test(lines[j])) continue;
      const elem = /^(\s*)-\s+(.+?)\s*$/.exec(lines[j]);
      if (!elem || elem[1].length < indent.length || /:\s/.test(elem[2])) break;
      ret.push({ key, value: scalar(elem[2].replace(/\s+#.*$/, "")) });
    }
  }
  return ret;
}

function workflows(dir: string): string[] {
  return [".github/workflows/*.yml", ".github/workflows/*.yaml"]
    .flatMap(glob => list(dir + glob))
    .concat([".gitlab-ci.yml", ".circleci/config.yml", ".travis.yml",
      "azure-pipelines.yml", "azure-pipelines.yaml"].map(file => dir + file));
}

function hasOldCi(content: string, admitsOldNode: (raw: string) => boolean): boolean {
  const entries = yamlEntries(content);
  const nodeKeys = new Set(["node-version", "node_version", "node_js", "NODE_VERSION"]);
  for (const { key, value } of entries) {
    if (!nodeKeys.has(key)) continue;
    for (const matrix of value.matchAll(/\b(?:matrix|env)\.([\w-]+)\b/g)) nodeKeys.add(matrix[1]);
  }
  return entries.some(({ key, value }) => (nodeKeys.has(key) && admitsOldNode(value)) ||
    (key === "image" && /^node:v?\d/.test(value) && admitsOldNode(value.slice(5).split(/[-@]/)[0])));
}

/**
 * The first evidence, from the file's directory up to the target's root, that the code runs on a Node below
 * `below` (a major or `[major, minor, patch]`):
 * package.json `engines.node`, `.nvmrc`, a GitHub action's `runs.using`, Serverless `nodejsNN.x` runtimes (with
 * `serverless: true`) and CI YAML (GitHub Actions, GitLab, CircleCI, Travis, Azure). It reads the target, not the
 * running Node. Ported from Dot's request-to-native-fetch and node-fetch-to-native-fetch (batch 5).
 *
 * A positive old-Node signal anywhere in the file's package ancestry or
 * applicable CI is a veto. No version or an unrecognized version does not
 * guess a target from the process executing the codemod.
 */
export function nodeTargetBelow(filename: string, below: number | readonly [number, number, number], options: { serverless?: boolean } = {}): Evidence | undefined {
  const admitsOldNode = (raw: string) => admitsNodeBelow(raw, below);
  const path = filename.replace(/\\/g, "/").replace(/^\.\//, "");
  if (path.startsWith("/") || path.split("/").includes("..")) return;
  const segments = path.split("/").slice(0, -1);
  const dirs = [""];
  for (const segment of segments) {
    if (segment) dirs.push(dirs[dirs.length - 1] + segment + "/");
  }
  for (const dir of dirs.slice().reverse()) {
    const p = dir + "package.json", manifest = read(p);
    if (manifest) {
      let node: unknown;
      try {
        node = (JSON.parse(manifest) as { engines?: { node?: unknown } }).engines?.node;
      } catch {
        node = undefined;
      }
      if ((typeof node === "string" || typeof node === "number") && admitsOldNode(String(node))) {
        return { source: p + " engines.node" };
      }
    }
    const rc = dir + ".nvmrc", nvm = read(rc);
    if (nvm && admitsOldNode(nvm.split(/\r?\n/).map(line =>
      scalar(line.split("#")[0])).find(Boolean) ?? "")) return { source: rc };
    for (const action of ["action.yml", "action.yaml"]) {
      const actionFile = dir + action;
      const content = read(actionFile);
      if (content && yamlEntries(content).some(({ key, value }) =>
        key === "using" && /^node\d+$/.test(value) && admitsOldNode(value.slice(4)))) {
        return { source: actionFile + " runs.using" };
      }
    }
    for (const name of options.serverless ? ["serverless.yml", "serverless.yaml"] : []) {
      const target = dir + name;
      const content = read(target);
      if (content && yamlEntries(content).some(({ key, value }) => {
        const release = /^nodejs(\d+)\.x$/.exec(value);
        return key === "runtime" && !!release && admitsOldNode(release[1]);
      })) return { source: target + " Node runtime" };
    }
    for (const filename of [...new Set(workflows(dir))].sort()) {
      const content = read(filename);
      if (content && hasOldCi(content, admitsOldNode)) return { source: filename + " CI Node target" };
    }
  }
}

/** `nodeTargetBelow(filename, 18, options)`: the first evidence that the code runs on a Node without a global `fetch`. */
export function oldNodeTarget(filename: string, options: { serverless?: boolean } = {}): Evidence | undefined {
  return nodeTargetBelow(filename, 18, options);
}
