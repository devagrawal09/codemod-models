import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "glob",
    ecosystem: "npm",
    modules: [
      "glob"
    ],
    modeledFor: "7.x"
  },
  sinks: [
    {
      api: "default",
      kind: "path",
      args: [
        0,
        {
          arg: 1,
          option: "cwd"
        },
        {
          arg: 1,
          option: "root"
        }
      ]
    },
    {
      api: "glob",
      kind: "path",
      args: [
        0,
        {
          arg: 1,
          option: "cwd"
        },
        {
          arg: 1,
          option: "root"
        }
      ]
    },
    {
      api: "sync",
      kind: "path",
      args: [
        0,
        {
          arg: 1,
          option: "cwd"
        },
        {
          arg: 1,
          option: "root"
        }
      ]
    },
    {
      api: "Glob",
      kind: "path",
      args: [
        0,
        {
          arg: 1,
          option: "cwd"
        },
        {
          arg: 1,
          option: "root"
        }
      ]
    },
    {
      api: "GlobSync",
      kind: "path",
      args: [
        0,
        {
          arg: 1,
          option: "cwd"
        },
        {
          arg: 1,
          option: "root"
        }
      ]
    }
  ],
  inert: [
    "hasMagic"
  ]
};

/**
 * glob 7 (CommonJS: the module is `glob(pattern, options, callback)`, with `glob.sync`, `glob.glob`, `glob.Glob` and
 * `glob.GlobSync`). Each lists the files `pattern` matches under `options.cwd`; `options.root` is where absolute patterns
 * are mounted.
 */
export function glob() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default glob;
