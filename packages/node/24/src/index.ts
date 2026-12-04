import type { LibrarySecurity, SensitiveAction, Sink } from "@codemod-models/security-facts-1";

const both = (name: string) => [name, `${name}Sync`];
const modules = (name: string) => [`node:${name}`, name];

const SHELL = [...both("exec")];
const ARGV = [...both("execFile"), ...both("spawn"), "fork"];

const CHILD_PROCESS: LibrarySecurity = {
  library: { name: "node:child_process", ecosystem: "platform", modules: modules("child_process"), modeledFor: "24.x" },
  sinks: [
    ...SHELL.map((api): Sink => ({ api, kind: "command", variant: "shell", args: [0], note: "the string runs in a shell" })),
    ...ARGV.map((api): Sink => ({ api, kind: "command", variant: "argv", args: [0], note: "the first argument is the program; the array holds its arguments" })),
    ...ARGV.filter((api) => api !== "fork").flatMap((api): Sink[] => [
      { api, kind: "command", variant: "shell", args: [0, 1], when: { arg: { arg: 2, option: "shell" }, equals: true }, note: "`shell: true` joins the program and its arguments into a shell string" },
      { api, kind: "command", variant: "shell", args: [0], when: { arg: { arg: 1, option: "shell" }, equals: true }, note: "`shell: true` runs the string in a shell" },
    ]),
  ],
  actions: [...SHELL, ...ARGV].map((api): SensitiveAction => ({ api, kind: "exec" })),
};

const READ = ["readFile", "readdir", "stat", "lstat", "open", "access", "exists", "opendir", "readlink", "realpath", "createReadStream", "watch", "readv", "openAsBlob"];
const WRITE = ["writeFile", "appendFile", "mkdir", "truncate", "chmod", "chown", "utimes", "createWriteStream", "mkdtemp"];
const WRITE_TWO = ["rename", "copyFile", "cp", "symlink", "link"];
const DELETE = ["unlink", "rm", "rmdir"];
const NO_SYNC = new Set(["createReadStream", "createWriteStream", "watch", "openAsBlob"]);

const forms = (name: string): string[] => (NO_SYNC.has(name) ? [name] : [name, `${name}Sync`, `promises.${name}`]);
const fsSink = (name: string, args: number[]): Sink[] => forms(name).map((api) => ({ api, kind: "path", args }));
const fsAction = (name: string, kind: SensitiveAction["kind"]): SensitiveAction[] => forms(name).map((api) => ({ api, kind }));

const FS: LibrarySecurity = {
  library: { name: "node:fs", ecosystem: "platform", modules: [...modules("fs"), ...modules("fs/promises")], modeledFor: "24.x" },
  sinks: [...READ, ...WRITE, ...DELETE].flatMap((name) => fsSink(name, [0])).concat(WRITE_TWO.flatMap((name) => fsSink(name, [0, 1]))),
  actions: [...[...WRITE, ...WRITE_TWO].flatMap((name) => fsAction(name, "fs-write")), ...DELETE.flatMap((name) => fsAction(name, "fs-delete"))],
};

const PATH: LibrarySecurity = {
  library: { name: "node:path", ecosystem: "platform", modules: modules("path"), modeledFor: "24.x" },
  propagators: ["join", "resolve", "normalize", "relative", "format", "dirname", "toNamespacedPath", "posix.join", "posix.resolve", "posix.normalize", "win32.join", "win32.resolve", "win32.normalize"].map((api) => ({ api })),
  sanitizers: [{ api: "basename", for: ["path"], note: "drops every directory part; a bare `..` still comes back as `..`" }, { api: "posix.basename", for: ["path"] }, { api: "win32.basename", for: ["path"] }, { api: "extname", for: ["path", "sql", "command", "url"] }],
  inert: ["isAbsolute", "parse", "sep", "delimiter"],
};

const REQUEST_ARGS = [0, { arg: 0, option: "host" }, { arg: 0, option: "hostname" }, { arg: 0, option: "href" }];
const HTTP: LibrarySecurity = {
  library: { name: "node:http", ecosystem: "platform", modules: [...modules("http"), ...modules("https"), ...modules("http2")], modeledFor: "24.x" },
  sinks: ["request", "get", "connect"].map((api): Sink => ({ api, kind: "url", args: REQUEST_ARGS, note: "the URL, or the host of the options, is where the request goes" })),
  actions: ["request", "get"].map((api): SensitiveAction => ({ api, kind: "outbound-request" })),
  switches: [
    { api: "request", arg: { arg: 0, option: "rejectUnauthorized" }, concern: "tls-verify", unsafe: [false] },
    { api: "get", arg: { arg: 0, option: "rejectUnauthorized" }, concern: "tls-verify", unsafe: [false] },
    { api: "Agent", arg: { arg: 0, option: "rejectUnauthorized" }, concern: "tls-verify", unsafe: [false] },
  ],
  inert: ["createServer", "Agent", "STATUS_CODES", "METHODS"],
};

const UTIL: LibrarySecurity = {
  library: { name: "node:util", ecosystem: "platform", modules: [...modules("util"), ...modules("url"), ...modules("querystring"), ...modules("buffer")], globals: ["Buffer"], modeledFor: "24.x" },
  propagators: ["format", "inspect", "URL", "URL().toString", "URL().href", "fileURLToPath", "pathToFileURL", "parse", "stringify", "unescape", "Buffer.from", "Buffer.concat", "Buffer.from().toString"].map((api) => ({ api })),
  sanitizers: [{ api: "escape", for: ["url"] }],
};

/**
 * Node.js 24 built-ins as the security models see them. Each piece covers one module group:
 *
 * ```ts
 * const libraries = [...node().security()];           // every group
 * const onlyProcesses = node().childProcess();        // node:child_process
 * ```
 */
export function node() {
  return {
    /** `node:child_process`: shell strings, argv programs, `shell: true`. */
    childProcess: (): LibrarySecurity => CHILD_PROCESS,
    /** `node:fs` and `node:fs/promises`: every call that takes a path, and which of them write or delete. */
    fs: (): LibrarySecurity => FS,
    /** `node:path`: which helpers carry their input and which drop directory parts. */
    path: (): LibrarySecurity => PATH,
    /** `node:http`, `node:https`, `node:http2`: outbound requests and the TLS verification switch. */
    http: (): LibrarySecurity => HTTP,
    /** `node:util`, `node:url`, `node:querystring`, `Buffer`: helpers that carry their input. */
    util: (): LibrarySecurity => UTIL,
    /** Every group. */
    security: (): LibrarySecurity[] => [CHILD_PROCESS, FS, PATH, HTTP, UTIL],
  };
}

export default node;
