/** Sync `node:fs` calls with a promise twin of the same name without `Sync` and the same arguments. */
export const CONVERT: ReadonlySet<string> = new Set([
  "accessSync",
  "appendFileSync",
  "chmodSync",
  "chownSync",
  "copyFileSync",
  "cpSync",
  "lchmodSync",
  "lchownSync",
  "linkSync",
  "lstatSync",
  "lutimesSync",
  "mkdirSync",
  "mkdtempSync",
  "readdirSync",
  "readFileSync",
  "readlinkSync",
  "realpathSync",
  "renameSync",
  "rmSync",
  "rmdirSync",
  "statSync",
  "statfsSync",
  "symlinkSync",
  "truncateSync",
  "unlinkSync",
  "utimesSync",
  "writeFileSync",
]);

/** Calls on file descriptors: `fs.promises.open` gives a `FileHandle`, not a number. */
export const FD_HANDLE: ReadonlySet<string> = new Set([
  "openSync",
  "mkstempSync",
  "closeSync",
  "readSync",
  "writeSync",
  "fstatSync",
  "ftruncateSync",
  "fsyncSync",
  "fdatasyncSync",
  "fchmodSync",
  "fchownSync",
  "futimesSync",
  "readvSync",
  "writevSync",
]);

export type Classified = { twin: string } | { reason: "no-twin" | "fd-handle" };

/**
 * What to do with `fs.<name>`: its promise twin, or why there is none.
 * `existsSync` (no `exists`), `globSync` (an async iterator), `opendirSync`
 * and `mkdtempDisposableSync` (not drop-ins) and any other `*Sync` are `no-twin`.
 */
export function classify(name: string): Classified {
  if (CONVERT.has(name)) return { twin: name.slice(0, -"Sync".length) };
  if (FD_HANDLE.has(name)) return { reason: "fd-handle" };
  return { reason: "no-twin" };
}

/** Module specifiers that are `node:fs`. Not `fs-extra`, not `graceful-fs`. */
export function isFsModule(specifier: string): boolean {
  return specifier === "fs" || specifier === "node:fs";
}
