import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "glob",
    ecosystem: "npm",
    modules: [
      "glob"
    ],
    modeledFor: "15.x"
  },
  sinks: [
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
      api: "globSync",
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
      api: "globIterate",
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
      api: "globIterateSync",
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
      api: "iterate",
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
      api: "iterateSync",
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
    "hasMagic",
    "escape",
    "unescape"
  ]
};

/**
 * glob 15. `glob(pattern, options)` and its relatives list the files `pattern` matches under `options.cwd`;
 * `options.root` is where absolute patterns are mounted.
 */
export function glob() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default glob;
