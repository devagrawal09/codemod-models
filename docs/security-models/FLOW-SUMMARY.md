# Per-function flow summaries

Status: prototype in TypeScript on the 2.1 `dataflow` (`packages/taint/1/src/summary.ts`), used by `taint-1`. Written
2026-12-04 at Dev's request. The engine API below is a proposal.

## The problem

When a taint path crosses one of the repository's own functions, the 2.1 dataflow knows the argument comes back out
as the call's result, and the backward crawl takes that edge: `cleanName(req.params.name)` reaches
`req.params.name` without entering `cleanName`. So a cleaner inside the function is never on the path, and every
helper reads as "no sanitizer". On nexus-terminal that was 7 false alarms through `sanitizeThemeNameInternal`
(which calls `sanitize-filename`), 5 through `buildLocalCopyPath`, and the Docker container id. The opposite gap is
the same shape: a sink inside a helper (`runDb(db, sql)` → `db.run(sql)`) is reported at the helper's line, if at
all, never where the input goes in.

## The summary

One per function, built from the inside, cached for the run. Facts only: which calls and tests are there. The engine
never decides what a sanitizer is; the taint step reads the calls against the library models.

```ts
/** Proposed: dataflow(lang).summary(fn) */
interface FnSummary {
  fn: SgNode;
  name: string;
  params: ParamSummary[];          // one per plain parameter; a destructured one has none
}
interface ParamSummary {
  index: number;
  name: string;
  /** Whether the parameter reaches the returned value from every return, some, or none. */
  reaches: "all" | "some" | "none";
  /** Calls on every path from the parameter to the return: take one out and the parameter no longer reaches it. */
  every: CallOnPath[];
  /** Calls on some paths only. */
  some: CallOnPath[];
  /** `if (cond) throw|return` where `cond` reads the parameter (or a variable made from it), before a return. */
  tests: { condition: SgNode; exit: "throw" | "return" }[];
  /** Calls inside that receive a value made from the parameter, and at which argument: sinks inside helpers. */
  inner: { call: SgNode; arg: number }[];
}
interface CallOnPath {
  call: SgNode;
  /** The argument that carries the value (-1: the receiver). */
  arg: number;
  /** The nodes after the call, toward the return: what the result is joined to on the way. */
  after: SgNode[];
}
```

How the prototype builds it, with today's lookups only:

| Fact | How |
| --- | --- |
| `reaches` | `crawl([sources], returnValue, { stopAt: params })` per `return`; is the parameter's node reached |
| calls on some path | the call nodes reached from the returns from which a crawl reaches the parameter |
| calls on every path | recrawl from the returns with `stopAt: [...params, call]`; the parameter is no longer reached by a path that avoids the call |
| `tests` | syntactic: `if` statements of the function itself, before its last return, whose condition names the parameter or a local whose initializer reaches it, and whose branch starts with `throw` or `return` |
| `inner` | for each call in the function, each argument that names such a value and from which a crawl reaches the parameter |
| callee of a call | `dataflow.returns.get(call)`: the callee's returned values, and their enclosing function |

## How the taint step uses it

When the backward path goes through a call to a function of the repository (`returns.get(call)` is not empty), the
step takes the argument the path came in by and reads that parameter's summary for the sink's kind:

| Summary says | Verdict | Evidence |
| --- | --- | --- |
| a sanitizer for this kind (a library model's, or a character-class `replace`) is on every path, and the parameter reaches every return | the call is a sanitizer on the path; `sanitized` if no other path avoids it | the function, the cleaning call and its line |
| the same, through a call to another function of the repository whose summary cleans on every path | composes (two helpers deep cleans) | each function passed through, then the cleaner |
| a cleaner only on some paths, or the parameter reaches only some returns | `needs_review`, "cleans it on some paths only" | the call, and that it is on some paths |
| only tests | `needs_review`, "a check runs, whether it is enough is not decided" | each test's line |
| nothing | unchanged: `tainted` (or `needs_review` for another reason) | "through `f`, a function of the repository" |

A function already being read (recursion, `cycleA` → `cycleB` → `cycleA`) counts as nothing on that path: cycles are
read pessimistically, so a recursive pair whose only way out is a cleaner is "cleans on some paths only".

`taint().helperSinks(root, ctx)` reads `inner`: a call to a function whose parameter reaches a library sink's
dangerous argument inside (directly or through up to three more functions) is a sink at that argument, reported at the
call with the API written `node:fs.readFileSync (inside \`readTheme\`)`. The sink inside the helper is still reported
on its own line too.

**Helper sinks are a fallback** (wired in `taint-injection`). The 2.1 backward crawl from a sink inside a helper
usually goes on to the helper's callers, so that sink's own record already holds the flow, its sanitizer or its
check. Reported unconditionally, a helper sink repeats the same flow at every layer (a service called from a route
gave a record at the route, the service and the sink), turns every helper whose parameter nobody passes input to
into an `unknown` at each call, and loses what the inner record knew (a check, a sanitizer the crawl saw from the
inside). The first regression with them unconditional: injection mutation suites 67 → 52 and 30 → 20 passing (every
loss an extra finding at a call), ChattyPlay-Agent 23 → 55 reports, no flow gained. So each hit carries `inside`, the
library sink's place, and `taint().helperFallbacks()` keeps a helper flow only when it is `tainted` or
`needs_review` and the library sink inside has no `tainted`, `needs_review` or `sanitized` record of the same rule
anywhere in the run: the case where the crawl from inside could not reach a caller that passes input.

## What needed control flow, and what dataflow alone gave

- **Dataflow alone was enough** for `reaches`, `every`/`some` and `inner`: they are reachability questions over value
  edges, and "every path" is "removing this node disconnects the parameter from the return". With the 2.1 crawl
  that costs one crawl per candidate call; the engine can answer it from dominators of its value graph.
- **Control flow is what the tests need.** "Can this test end the function before the value is returned" is a
  control-flow question (does the `if` dominate the return, does its branch always leave). The prototype reads it from
  syntax. An engine summary should compute it from the CFG: the condition dominates the return and its exiting branch
  post-dominates nothing that reaches the return.
- **"Every path" here is every dataflow route, not every control path.** `if (trusted) return name; return
  sanitize(name)` is right because the two routes are two `return`s. A cleaner applied conditionally to the same
  variable (`if (x) name = sanitize(name); return name`) gives two dataflow routes to the one return only if the
  engine's `sources` keep both definitions; with SSA-style def-use edges it does, without them it does not.

## What the syntactic approximation misses

- Tests that are not an `if` with a `throw`/`return` at the start of its branch: `assert(...)`, a guard function that
  throws (`ensureSafe(name)`), `x || throwError()`, a `switch`, a check in a `try` whose `catch` swallows the throw,
  an early `return` inside a loop, and `else` branches.
- Tests after the value was copied into an object or array (only plain locals made from the parameter are followed).
- Whether a test is enough. It is reported as a check, never as a sanitizer.
- A test placed after the return it should guard is ignored by position only: the prototype compares source offsets,
  not control flow, so a test in a branch that does not lead to the return still counts.
- Destructured parameters, `arguments`, rest parameters, and values that come back through `this` or a mutated
  argument instead of the return value.
- Methods called through dynamic dispatch, callbacks passed to library functions (`array.map(clean)`), and functions
  the engine's `returns` lookup does not resolve; for those the step falls back to "through `f`, a function of the
  repository".
- Cycles, read pessimistically (above).

## Limits of the prototype's cost

A summary costs one crawl per return, per local, per call reached and per argument that names the parameter, each
bounded (`maxDepth` 40, `maxSteps` 4,000). Summaries are cached by function for the whole run, so a helper called from
many places is read once. An engine summary would replace all of this with one pass over the function.
