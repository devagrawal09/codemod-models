import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "simple-git",
    ecosystem: "npm",
    modules: [
      "simple-git"
    ],
    modeledFor: "4.x"
  },
  types: {
    "simpleGit()": [
      "SimpleGit",
      "SimpleGitBase",
      "Response"
    ]
  },
  sinks: [
    {
      api: "simpleGit().raw",
      kind: "command",
      variant: "argv",
      args: [
        0,
        1,
        2,
        3,
        4,
        5
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "simpleGit().pull",
      kind: "command",
      variant: "argv",
      args: [
        0,
        1
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "simpleGit().fetch",
      kind: "command",
      variant: "argv",
      args: [
        0,
        1
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "simpleGit().push",
      kind: "command",
      variant: "argv",
      args: [
        0,
        1
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "simpleGit().mergeFromTo",
      kind: "command",
      variant: "argv",
      args: [
        0,
        1
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "simpleGit().checkout",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "simpleGit().checkoutLocalBranch",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "simpleGit().show",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "simpleGit().revparse",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "simpleGit().checkoutBranch",
      kind: "command",
      variant: "argv",
      args: [
        0,
        1
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "simpleGit().clone",
      kind: "command",
      variant: "argv",
      args: [
        2
      ],
      note: "the options array or object; the repository and directory are passed after `--`"
    },
    {
      api: "simpleGit().mirror",
      kind: "command",
      variant: "argv",
      args: [
        2
      ],
      note: "the options array or object; the repository and directory are passed after `--`"
    },
    {
      api: "simpleGit().clone",
      kind: "url",
      args: [
        0
      ],
      note: "the repository git fetches"
    },
    {
      api: "simpleGit().mirror",
      kind: "url",
      args: [
        0
      ],
      note: "the repository git fetches"
    },
    {
      api: "simpleGit().clone",
      kind: "path",
      args: [
        1
      ]
    },
    {
      api: "simpleGit().mirror",
      kind: "path",
      args: [
        1
      ]
    },
    {
      api: "simpleGit",
      kind: "command",
      variant: "argv",
      args: [
        {
          arg: 0,
          option: "binary"
        },
        {
          arg: 1,
          option: "binary"
        }
      ],
      note: "the program run instead of git (checked against a path pattern unless `unsafe.allowUnsafeCustomBinary`)"
    },
    {
      api: "simpleGit",
      kind: "command",
      variant: "argv",
      args: [
        {
          arg: 0,
          option: "config"
        },
        {
          arg: 1,
          option: "config"
        }
      ],
      note: "`key=value` pairs passed as `-c` to every command; keys such as `core.sshCommand` name a program"
    },
    {
      api: "simpleGit().customBinary",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the program run instead of git"
    },
    {
      api: "simpleGit",
      kind: "path",
      args: [
        0,
        {
          arg: 0,
          option: "baseDir"
        },
        {
          arg: 1,
          option: "baseDir"
        }
      ],
      note: "the working directory of every command"
    },
    {
      api: "simpleGit().cwd",
      kind: "path",
      args: [
        0,
        {
          arg: 0,
          option: "path"
        }
      ]
    }
  ],
  actions: [
    {
      api: "simpleGit().raw",
      kind: "exec"
    },
    {
      api: "simpleGit().cmd",
      kind: "exec"
    },
    {
      api: "simpleGit().clone",
      kind: "exec"
    },
    {
      api: "simpleGit().mirror",
      kind: "exec"
    },
    {
      api: "simpleGit().pull",
      kind: "exec"
    },
    {
      api: "simpleGit().fetch",
      kind: "exec"
    },
    {
      api: "simpleGit().push",
      kind: "exec"
    },
    {
      api: "simpleGit().checkout",
      kind: "exec"
    },
    {
      api: "simpleGit().checkoutBranch",
      kind: "exec"
    },
    {
      api: "simpleGit().checkoutLocalBranch",
      kind: "exec"
    },
    {
      api: "simpleGit().init",
      kind: "exec"
    },
    {
      api: "simpleGit().add",
      kind: "exec"
    },
    {
      api: "simpleGit().commit",
      kind: "exec"
    },
    {
      api: "simpleGit().merge",
      kind: "exec"
    },
    {
      api: "simpleGit().mergeFromTo",
      kind: "exec"
    },
    {
      api: "simpleGit().rebase",
      kind: "exec"
    },
    {
      api: "simpleGit().reset",
      kind: "exec"
    },
    {
      api: "simpleGit().rm",
      kind: "exec"
    },
    {
      api: "simpleGit().mv",
      kind: "exec"
    },
    {
      api: "simpleGit().clean",
      kind: "exec"
    },
    {
      api: "simpleGit().addConfig",
      kind: "exec"
    },
    {
      api: "simpleGit().addRemote",
      kind: "exec"
    },
    {
      api: "simpleGit().submoduleAdd",
      kind: "exec"
    },
    {
      api: "simpleGit().submoduleUpdate",
      kind: "exec"
    },
    {
      api: "simpleGit().applyPatch",
      kind: "exec"
    },
    {
      api: "simpleGit().tag",
      kind: "exec"
    },
    {
      api: "simpleGit().branch",
      kind: "exec"
    },
    {
      api: "simpleGit().deleteLocalBranch",
      kind: "exec"
    },
    {
      api: "simpleGit().stash",
      kind: "exec"
    }
  ],
  inert: [
    "pathspec",
    "refName",
    "remoteUrl",
    "grepQueryBuilder",
    "CleanOptions",
    "ResetMode",
    "GitConfigScope",
    "CheckRepoActions",
    "DiffNameStatus"
  ]
};

/**
 * simple-git 4 (the named export `simpleGit`). Each method starts `git` (no shell) with an argv array. `raw(args)`,
 * `pull(remote, branch)`, `fetch(remote, branch)`, `push(remote, branch)` and `checkout(what)` put values in argv as
 * they are, where a leading `-` is read as an option. `clone(repo, dir)` passes `repo` and `dir` as pathspecs, so
 * they are never options, but `repo` still chooses what is fetched. The `cmd` tag checks each value it is given.
 *
 * ```ts
 * await git.raw(["log", ref]);       // ref can be read as an option
 * await git.cmd`log ${refName(ref)}`; // checked: one argument, never an option
 * ```
 */
export function simpleGit() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default simpleGit;
