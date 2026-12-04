import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "fast-glob",
    ecosystem: "npm",
    modules: [
      "fast-glob"
    ],
    modeledFor: "3.x"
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
        }
      ]
    },
    {
      api: "globStream",
      kind: "path",
      args: [
        0,
        {
          arg: 1,
          option: "cwd"
        }
      ]
    },
    {
      api: "async",
      kind: "path",
      args: [
        0,
        {
          arg: 1,
          option: "cwd"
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
        }
      ]
    },
    {
      api: "stream",
      kind: "path",
      args: [
        0,
        {
          arg: 1,
          option: "cwd"
        }
      ]
    }
  ],
  propagators: [
    {
      api: "escapePath"
    },
    {
      api: "convertPathToPattern"
    },
    {
      api: "posix.escapePath"
    },
    {
      api: "posix.convertPathToPattern"
    },
    {
      api: "win32.escapePath"
    },
    {
      api: "win32.convertPathToPattern"
    }
  ],
  inert: [
    "isDynamicPattern",
    "generateTasks"
  ]
};

/**
 * fast-glob 3. `fg(patterns, options)` (also `glob`, `async`, `sync`, `globSync`, `stream`, `globStream`) lists the
 * files `patterns` match under `options.cwd`. `escapePath` escapes glob characters; it does not stop `..`.
 */
export function fastGlob() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default fastGlob;
