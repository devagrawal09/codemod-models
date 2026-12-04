import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "fs-extra",
    ecosystem: "npm",
    modules: [
      "fs-extra"
    ],
    modeledFor: "11.x"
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
    },
    {
      api: "readJson",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "readJsonSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "readJSON",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "readJSONSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "pathExists",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "pathExistsSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "outputFile",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "outputFileSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "outputJson",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "outputJsonSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "outputJSON",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "outputJSONSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "writeJson",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "writeJsonSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "writeJSON",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "writeJSONSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "ensureFile",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "ensureFileSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "ensureDir",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "ensureDirSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "mkdirp",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "mkdirpSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "mkdirs",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "mkdirsSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "createFile",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "createFileSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "remove",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "removeSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "emptyDir",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "emptyDirSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "emptydir",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "emptydirSync",
      kind: "path",
      args: [
        0
      ]
    },
    {
      api: "copy",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "copySync",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "move",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "moveSync",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "ensureLink",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "ensureLinkSync",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "ensureSymlink",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "ensureSymlinkSync",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "createLink",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "createLinkSync",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "createSymlink",
      kind: "path",
      args: [
        0,
        1
      ]
    },
    {
      api: "createSymlinkSync",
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
    },
    {
      api: "outputFile",
      kind: "fs-write"
    },
    {
      api: "outputFileSync",
      kind: "fs-write"
    },
    {
      api: "outputJson",
      kind: "fs-write"
    },
    {
      api: "outputJsonSync",
      kind: "fs-write"
    },
    {
      api: "outputJSON",
      kind: "fs-write"
    },
    {
      api: "outputJSONSync",
      kind: "fs-write"
    },
    {
      api: "writeJson",
      kind: "fs-write"
    },
    {
      api: "writeJsonSync",
      kind: "fs-write"
    },
    {
      api: "writeJSON",
      kind: "fs-write"
    },
    {
      api: "writeJSONSync",
      kind: "fs-write"
    },
    {
      api: "ensureFile",
      kind: "fs-write"
    },
    {
      api: "ensureFileSync",
      kind: "fs-write"
    },
    {
      api: "ensureDir",
      kind: "fs-write"
    },
    {
      api: "ensureDirSync",
      kind: "fs-write"
    },
    {
      api: "mkdirp",
      kind: "fs-write"
    },
    {
      api: "mkdirpSync",
      kind: "fs-write"
    },
    {
      api: "mkdirs",
      kind: "fs-write"
    },
    {
      api: "mkdirsSync",
      kind: "fs-write"
    },
    {
      api: "createFile",
      kind: "fs-write"
    },
    {
      api: "createFileSync",
      kind: "fs-write"
    },
    {
      api: "copy",
      kind: "fs-write"
    },
    {
      api: "copySync",
      kind: "fs-write"
    },
    {
      api: "move",
      kind: "fs-write"
    },
    {
      api: "moveSync",
      kind: "fs-write"
    },
    {
      api: "ensureLink",
      kind: "fs-write"
    },
    {
      api: "ensureLinkSync",
      kind: "fs-write"
    },
    {
      api: "ensureSymlink",
      kind: "fs-write"
    },
    {
      api: "ensureSymlinkSync",
      kind: "fs-write"
    },
    {
      api: "createLink",
      kind: "fs-write"
    },
    {
      api: "createLinkSync",
      kind: "fs-write"
    },
    {
      api: "createSymlink",
      kind: "fs-write"
    },
    {
      api: "createSymlinkSync",
      kind: "fs-write"
    },
    {
      api: "remove",
      kind: "fs-delete"
    },
    {
      api: "removeSync",
      kind: "fs-delete"
    },
    {
      api: "emptyDir",
      kind: "fs-delete"
    },
    {
      api: "emptyDirSync",
      kind: "fs-delete"
    },
    {
      api: "emptydir",
      kind: "fs-delete"
    },
    {
      api: "emptydirSync",
      kind: "fs-delete"
    }
  ]
};

/**
 * fs-extra. Every `node:fs` method (callback, sync and promise forms), plus `copy`, `move`, `remove`, `emptyDir`,
 * `ensureFile`, `ensureDir`, `outputFile`, `outputJson`, `readJson` and `writeJson`. Each takes a path.
 */
export function fsExtra() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default fsExtra;
