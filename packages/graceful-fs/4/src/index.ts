import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "graceful-fs",
    ecosystem: "npm",
    modules: [
      "graceful-fs"
    ],
    modeledFor: "4.x"
  },
  sinks: [
    {
      api: "readFile",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "readFileSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.readFile",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "readdir",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "readdirSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.readdir",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "stat",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "statSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.stat",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "lstat",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "lstatSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.lstat",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "open",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "openSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.open",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "access",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "accessSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.access",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "exists",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "existsSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.exists",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "opendir",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "opendirSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.opendir",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "readlink",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "readlinkSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.readlink",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "realpath",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "realpathSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.realpath",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "createReadStream",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "watch",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "writeFile",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "writeFileSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.writeFile",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "appendFile",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "appendFileSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.appendFile",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "mkdir",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "mkdirSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.mkdir",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "truncate",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "truncateSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.truncate",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "chmod",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "chmodSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.chmod",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "chown",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "chownSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.chown",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "utimes",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "utimesSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.utimes",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "createWriteStream",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "mkdtemp",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "mkdtempSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.mkdtemp",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "unlink",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "unlinkSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.unlink",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "rm",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "rmSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.rm",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "rmdir",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "rmdirSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "promises.rmdir",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "rename",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "renameSync",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "promises.rename",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "copyFile",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "copyFileSync",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "promises.copyFile",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "cp",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "cpSync",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "promises.cp",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "symlink",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "symlinkSync",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "promises.symlink",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "link",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "linkSync",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "promises.link",
      kind: "path",
      args: [
        0,
        1
      ]
    }
  ],
  actions: [
    {
      api: "writeFile",
      kind: "fs-write"
    },
    {
      api: "writeFileSync",
      kind: "fs-write"
    },
    {
      api: "promises.writeFile",
      kind: "fs-write"
    },
    {
      api: "appendFile",
      kind: "fs-write"
    },
    {
      api: "appendFileSync",
      kind: "fs-write"
    },
    {
      api: "promises.appendFile",
      kind: "fs-write"
    },
    {
      api: "mkdir",
      kind: "fs-write"
    },
    {
      api: "mkdirSync",
      kind: "fs-write"
    },
    {
      api: "promises.mkdir",
      kind: "fs-write"
    },
    {
      api: "truncate",
      kind: "fs-write"
    },
    {
      api: "truncateSync",
      kind: "fs-write"
    },
    {
      api: "promises.truncate",
      kind: "fs-write"
    },
    {
      api: "chmod",
      kind: "fs-write"
    },
    {
      api: "chmodSync",
      kind: "fs-write"
    },
    {
      api: "promises.chmod",
      kind: "fs-write"
    },
    {
      api: "chown",
      kind: "fs-write"
    },
    {
      api: "chownSync",
      kind: "fs-write"
    },
    {
      api: "promises.chown",
      kind: "fs-write"
    },
    {
      api: "utimes",
      kind: "fs-write"
    },
    {
      api: "utimesSync",
      kind: "fs-write"
    },
    {
      api: "promises.utimes",
      kind: "fs-write"
    },
    {
      api: "createWriteStream",
      kind: "fs-write"
    },
    {
      api: "mkdtemp",
      kind: "fs-write"
    },
    {
      api: "mkdtempSync",
      kind: "fs-write"
    },
    {
      api: "promises.mkdtemp",
      kind: "fs-write"
    },
    {
      api: "rename",
      kind: "fs-write"
    },
    {
      api: "renameSync",
      kind: "fs-write"
    },
    {
      api: "promises.rename",
      kind: "fs-write"
    },
    {
      api: "copyFile",
      kind: "fs-write"
    },
    {
      api: "copyFileSync",
      kind: "fs-write"
    },
    {
      api: "promises.copyFile",
      kind: "fs-write"
    },
    {
      api: "cp",
      kind: "fs-write"
    },
    {
      api: "cpSync",
      kind: "fs-write"
    },
    {
      api: "promises.cp",
      kind: "fs-write"
    },
    {
      api: "symlink",
      kind: "fs-write"
    },
    {
      api: "symlinkSync",
      kind: "fs-write"
    },
    {
      api: "promises.symlink",
      kind: "fs-write"
    },
    {
      api: "link",
      kind: "fs-write"
    },
    {
      api: "linkSync",
      kind: "fs-write"
    },
    {
      api: "promises.link",
      kind: "fs-write"
    },
    {
      api: "unlink",
      kind: "fs-delete"
    },
    {
      api: "unlinkSync",
      kind: "fs-delete"
    },
    {
      api: "promises.unlink",
      kind: "fs-delete"
    },
    {
      api: "rm",
      kind: "fs-delete"
    },
    {
      api: "rmSync",
      kind: "fs-delete"
    },
    {
      api: "promises.rm",
      kind: "fs-delete"
    },
    {
      api: "rmdir",
      kind: "fs-delete"
    },
    {
      api: "rmdirSync",
      kind: "fs-delete"
    },
    {
      api: "promises.rmdir",
      kind: "fs-delete"
    }
  ],
  inert: [
    "gracefulify"
  ]
};

/**
 * graceful-fs. A drop-in replacement for `node:fs`: the same methods, each taking a path.
 */
export function gracefulFs() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default gracefulFs;
