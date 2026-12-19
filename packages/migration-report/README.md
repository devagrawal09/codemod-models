# Migration report v2

The plain JSON and Markdown record observations and options. Options are listed
in a stable lexical order for diffs, not ranked. No workflow skills, MCP, boot
recipes, generated verification scripts or URL inventories are part of v2.
A route may appear in an issue location when its ownership is known.

- `schemaVersion: "2.0"`, `workflow`, and `status`: `refused`, `planned`, or
  `migrated`. A refusal writes nothing into the app unless the user explicitly
  requested a fresh JSON sidecar. A migration status does not claim native
  build, test or runtime parity.
- Optional `source`: a recorded pre-migration Git commit, a relative marker
  path, or both. Never invent a commit or pass a machine-specific checkout path.
- `issues`: stable kind ID, bucket, severity, sorted source/route locations,
  and `done` stating what actually occurred. Different observations of the same
  stable kind retain all their locations and distinct options.
- `options`: an unranked array of `{kind, what, where, tradeoffs}`. Source app
  edits, workflow forks, and factual parameters describe actual scope, behavior
  at risk, and implementation size where known. An absent equivalent does not
  become an option to remove protection. Factual parameters confirm properties
  the workflow cannot observe, not permission to discard behavior.
- `verify`: checks pertinent to the actual issue, not a route sweep.
- `rerun.behavior`: what rerunning does, including when a marker prevents
  replanning, whether later output edits are retained, and what regeneration
  from original source replaces. On successful migration with leftovers,
  describe both source/fork regeneration and editing migrated output, without
  recommending one. Include the known source commit or marker in that guidance.
- `checks`: independent check outcomes, including missing prerequisites as
  `unavailable`. No phantom passes after a preflight refusal.

Source changes and scheduler/engine behavior are not inferred from exception
text. Adapters own check facts, map only known source shapes, and filter source
text, environment values, credentials and raw process output. The explicit
report path is for a fresh relative JSON artifact; the adapter checks collisions
and uses physical workspace containment enforced by the engine.

`workflowOption` converts a known extension point to neutral prose for
`options`. Extensions refer to the workflow's `EXTENDING.md`; the manifest,
framework facts, fixture, and validation gates remain in their own packages.
The report does not draft repros or write to an upstream repository.
