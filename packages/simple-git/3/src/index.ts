import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "simple-git",
    ecosystem: "npm",
    modules: [
      "simple-git"
    ],
    modeledFor: "3.x"
  },
  types: {
    "simpleGit()": [
      "SimpleGit",
      "SimpleGitBase",
      "Response"
    ],
    "default()": [
      "SimpleGit",
      "SimpleGitBase",
      "Response"
    ],
    "gitP()": [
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
      api: "default().raw",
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
      api: "default().pull",
      kind: "command",
      variant: "argv",
      args: [
        0,
        1
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "default().fetch",
      kind: "command",
      variant: "argv",
      args: [
        0,
        1
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "default().push",
      kind: "command",
      variant: "argv",
      args: [
        0,
        1
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "default().mergeFromTo",
      kind: "command",
      variant: "argv",
      args: [
        0,
        1
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "default().checkout",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "default().checkoutLocalBranch",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "default().show",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "default().revparse",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "default().checkoutBranch",
      kind: "command",
      variant: "argv",
      args: [
        0,
        1
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "default().clone",
      kind: "command",
      variant: "argv",
      args: [
        2
      ],
      note: "the options array or object; the repository and directory are passed after `--`"
    },
    {
      api: "default().mirror",
      kind: "command",
      variant: "argv",
      args: [
        2
      ],
      note: "the options array or object; the repository and directory are passed after `--`"
    },
    {
      api: "default().clone",
      kind: "url",
      args: [
        0
      ],
      note: "the repository git fetches"
    },
    {
      api: "default().mirror",
      kind: "url",
      args: [
        0
      ],
      note: "the repository git fetches"
    },
    {
      api: "default().clone",
      kind: "path",
      args: [
        1
      ]
    },
    {
      api: "default().mirror",
      kind: "path",
      args: [
        1
      ]
    },
    {
      api: "gitP().raw",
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
      api: "gitP().pull",
      kind: "command",
      variant: "argv",
      args: [
        0,
        1
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "gitP().fetch",
      kind: "command",
      variant: "argv",
      args: [
        0,
        1
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "gitP().push",
      kind: "command",
      variant: "argv",
      args: [
        0,
        1
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "gitP().mergeFromTo",
      kind: "command",
      variant: "argv",
      args: [
        0,
        1
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "gitP().checkout",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "gitP().checkoutLocalBranch",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "gitP().show",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "gitP().revparse",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "gitP().checkoutBranch",
      kind: "command",
      variant: "argv",
      args: [
        0,
        1
      ],
      note: "the value goes to git's argv as it is: one that starts with `-` is read as a git option, and some options run programs (`--upload-pack`, `-c core.sshCommand=...`)"
    },
    {
      api: "gitP().clone",
      kind: "command",
      variant: "argv",
      args: [
        2
      ],
      note: "the options array or object; the repository and directory are passed after `--`"
    },
    {
      api: "gitP().mirror",
      kind: "command",
      variant: "argv",
      args: [
        2
      ],
      note: "the options array or object; the repository and directory are passed after `--`"
    },
    {
      api: "gitP().clone",
      kind: "url",
      args: [
        0
      ],
      note: "the repository git fetches"
    },
    {
      api: "gitP().mirror",
      kind: "url",
      args: [
        0
      ],
      note: "the repository git fetches"
    },
    {
      api: "gitP().clone",
      kind: "path",
      args: [
        1
      ]
    },
    {
      api: "gitP().mirror",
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
      api: "default",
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
      api: "default",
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
      api: "gitP",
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
      api: "gitP",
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
      api: "default().customBinary",
      kind: "command",
      variant: "argv",
      args: [
        0
      ],
      note: "the program run instead of git"
    },
    {
      api: "gitP().customBinary",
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
      api: "default",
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
      api: "gitP",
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
    },
    {
      api: "default().cwd",
      kind: "path",
      args: [
        0,
        {
          arg: 0,
          option: "path"
        }
      ]
    },
    {
      api: "gitP().cwd",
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
    },
    {
      api: "default().raw",
      kind: "exec"
    },
    {
      api: "default().clone",
      kind: "exec"
    },
    {
      api: "default().mirror",
      kind: "exec"
    },
    {
      api: "default().pull",
      kind: "exec"
    },
    {
      api: "default().fetch",
      kind: "exec"
    },
    {
      api: "default().push",
      kind: "exec"
    },
    {
      api: "default().checkout",
      kind: "exec"
    },
    {
      api: "default().checkoutBranch",
      kind: "exec"
    },
    {
      api: "default().checkoutLocalBranch",
      kind: "exec"
    },
    {
      api: "default().init",
      kind: "exec"
    },
    {
      api: "default().add",
      kind: "exec"
    },
    {
      api: "default().commit",
      kind: "exec"
    },
    {
      api: "default().merge",
      kind: "exec"
    },
    {
      api: "default().mergeFromTo",
      kind: "exec"
    },
    {
      api: "default().rebase",
      kind: "exec"
    },
    {
      api: "default().reset",
      kind: "exec"
    },
    {
      api: "default().rm",
      kind: "exec"
    },
    {
      api: "default().mv",
      kind: "exec"
    },
    {
      api: "default().clean",
      kind: "exec"
    },
    {
      api: "default().addConfig",
      kind: "exec"
    },
    {
      api: "default().addRemote",
      kind: "exec"
    },
    {
      api: "default().submoduleAdd",
      kind: "exec"
    },
    {
      api: "default().submoduleUpdate",
      kind: "exec"
    },
    {
      api: "default().applyPatch",
      kind: "exec"
    },
    {
      api: "default().tag",
      kind: "exec"
    },
    {
      api: "default().branch",
      kind: "exec"
    },
    {
      api: "default().deleteLocalBranch",
      kind: "exec"
    },
    {
      api: "default().stash",
      kind: "exec"
    },
    {
      api: "gitP().raw",
      kind: "exec"
    },
    {
      api: "gitP().clone",
      kind: "exec"
    },
    {
      api: "gitP().mirror",
      kind: "exec"
    },
    {
      api: "gitP().pull",
      kind: "exec"
    },
    {
      api: "gitP().fetch",
      kind: "exec"
    },
    {
      api: "gitP().push",
      kind: "exec"
    },
    {
      api: "gitP().checkout",
      kind: "exec"
    },
    {
      api: "gitP().checkoutBranch",
      kind: "exec"
    },
    {
      api: "gitP().checkoutLocalBranch",
      kind: "exec"
    },
    {
      api: "gitP().init",
      kind: "exec"
    },
    {
      api: "gitP().add",
      kind: "exec"
    },
    {
      api: "gitP().commit",
      kind: "exec"
    },
    {
      api: "gitP().merge",
      kind: "exec"
    },
    {
      api: "gitP().mergeFromTo",
      kind: "exec"
    },
    {
      api: "gitP().rebase",
      kind: "exec"
    },
    {
      api: "gitP().reset",
      kind: "exec"
    },
    {
      api: "gitP().rm",
      kind: "exec"
    },
    {
      api: "gitP().mv",
      kind: "exec"
    },
    {
      api: "gitP().clean",
      kind: "exec"
    },
    {
      api: "gitP().addConfig",
      kind: "exec"
    },
    {
      api: "gitP().addRemote",
      kind: "exec"
    },
    {
      api: "gitP().submoduleAdd",
      kind: "exec"
    },
    {
      api: "gitP().submoduleUpdate",
      kind: "exec"
    },
    {
      api: "gitP().applyPatch",
      kind: "exec"
    },
    {
      api: "gitP().tag",
      kind: "exec"
    },
    {
      api: "gitP().branch",
      kind: "exec"
    },
    {
      api: "gitP().deleteLocalBranch",
      kind: "exec"
    },
    {
      api: "gitP().stash",
      kind: "exec"
    }
  ],
  inert: [
    "pathspec",
    "grepQueryBuilder",
    "CleanOptions",
    "ResetMode",
    "GitConfigScope",
    "CheckRepoActions",
    "DiffNameStatus"
  ]
};

/**
 * simple-git 3 (the default export, also named `simpleGit` and `gitP`; CommonJS `require('simple-git')` is the factory).
 * Each method starts `git` (no shell) with an argv array. `raw(args)`, `pull(remote, branch)`, `fetch(remote, branch)`,
 * `push(remote, branch)` and `checkout(what)` put values in argv as they are, where a leading `-` is read as an option.
 * `clone(repo, dir)` passes `repo` and `dir` as pathspecs (3.36), so they are never options, but `repo` still chooses
 * what is fetched.
 *
 * ```js
 * const git = require("simple-git")();
 * await git.raw(["log", ref]); // ref can be read as an option
 * ```
 */
export function simpleGit() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default simpleGit;
