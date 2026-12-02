import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";
import { files } from "codemod/files";
import { parse } from "codemod/ast-grep";
import { importsFrom, keyMatches, queryKeyOf, type KeyValue, type QueryKey } from "./lib.ts";
import { contains, findQueryProjects, QUERY_MODULES, type ProjectOptions, type QueryProject } from "./project.ts";
import {
  findClientCalls, findMutations, findQueries, findQueryClients, optionsSourceOf, queryApiOf, queryClientOf, queryOf,
  type ClientCall, type FindClientCallsOptions, type Mutation, type Query,
} from "./read.ts";
import { removeOption, renameKeys, renameOption, setOption, toOptionsForm, toQueryOptions, type RenameKeyOptions, type ToQueryOptionsOptions } from "./write.ts";

export { ADAPTERS, CORE, QUERY_MODULES } from "./project.ts";
export type { QueryProject, Adapter } from "./project.ts";
export type { Query, QueryKind, Mutation, QueryClientDef, ClientCall, FindClientCallsOptions } from "./read.ts";
export type { RenameKeyOptions, ToQueryOptionsOptions } from "./write.ts";
export { queryKeyOf, keyMatches, describeKey, type QueryKey, type KeyPart, type KeyValue, type KeyMatch } from "./lib.ts";

export interface TanstackQueryOptions extends ProjectOptions {}

const KNOWN = new Set(["checkVersion"]);
const SOURCE = /\.(tsx?|jsx?|mts|cts|mjs|cjs)$/;

export interface KeyUse {
  key: QueryKey;
  /** The query, mutation or client call the key belongs to. */
  in: Query | Mutation | ClientCall;
}

/**
 * The TanStack Query 4 model. Call it inside a step (a function step or a
 * `forEachFile` callback). Reading needs no project; edits that add imports
 * use the package of the file's Query app.
 */
export function tanstackQuery(options: TanstackQueryOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!KNOWN.has(key)) throw new Error(`tanstackQuery(): unknown option '${key}' (known: ${[...KNOWN].join(", ")})`);
  }
  const projects = findQueryProjects(options);
  const projectOf = (node: SgNode): QueryProject | null => {
    const file = node.getRoot().relativeFilename();
    return projects.find((p) => contains(p.dir, file)) ?? null;
  };

  /** Keys used inside `node`: queries' and mutations' keys and client calls' filters, including client calls whose receiver can't be followed. */
  const findKeys = (node: SgNode): KeyUse[] => {
    const out: KeyUse[] = [];
    for (const q of findQueries(node)) if (q.key && q.queryKeyNode && (q.optionsNode || q.form === "positional" || q.kind === "client")) out.push({ key: q.key, in: q });
    for (const m of findMutations(node)) {
      const key = queryKeyOf(m.optionsNode || m.form === "positional" ? m.mutationKeyNode : null);
      if (key) out.push({ key, in: m });
    }
    for (const c of findClientCalls(node, { unresolved: true })) {
      if (c.key && !out.some((u) => u.in.node.equals(c.node))) out.push({ key: c.key, in: c });
    }
    return out;
  };

  /** Every file of the Query apps (or the whole target when there are none) that imports Query. */
  const queryFiles = (): SgNode[] => {
    const dirs = projects.length ? projects.map((p) => p.dir) : ["."];
    const seen = new Set<string>();
    const roots: SgNode[] = [];
    for (const dir of dirs) {
      for (const path of files.list(dir === "." ? "**/*" : `${dir}/**/*`)) {
        if (!SOURCE.test(path) || path.includes("node_modules/") || path.endsWith(".d.ts") || seen.has(path)) continue;
        seen.add(path);
        const text = files.read(path);
        if (!text.includes("@tanstack/")) continue;
        const root = parse({ text, path }).root();
        if (importsFrom(root, QUERY_MODULES)) roots.push(root);
      }
    }
    return roots;
  };

  const packageFor = (node: SgNode, helper: string): string => {
    const project = projectOf(node);
    if (project) return project.packageName;
    throw new Error(`${helper}: ${node.getRoot().relativeFilename()} isn't in a package that declares TanStack Query 4`);
  };

  return {
    /** The packages that declare a Query 4 adapter or the core. */
    projects,
    projectOf,
    queryApiOf,
    findQueries,
    queryOf,
    findMutations,
    findQueryClients,
    queryClientOf,
    findClientCalls: (node: SgNode, opts?: FindClientCallsOptions): ClientCall[] => findClientCalls(node, opts),
    optionsSourceOf: (node: SgNode | null) => optionsSourceOf(node),
    findKeys,
    /** Keys inside `node` that start with `prefix` (or equal it, with `exact`); `unsure` ones are listed apart. */
    findKeysMatching: (node: SgNode, prefix: readonly KeyValue[], opts: { exact?: boolean } = {}) => {
      const uses = findKeys(node).map((use) => ({ ...use, match: keyMatches(use.key, prefix, opts) }));
      return { matching: uses.filter((u) => u.match === "match"), unsure: uses.filter((u) => u.match === "unsure") };
    },
    setOption,
    removeOption,
    renameOption,
    toOptionsForm,
    /**
     * Renames a query key prefix everywhere: in queries, mutations and client
     * calls of every file that imports Query (or inside `in` only), and in the
     * key factories and `const`s those keys are built from.
     */
    renameQueryKey: (from: readonly KeyValue[], to: readonly KeyValue[], opts: RenameKeyOptions & { in?: SgNode } = {}): CommitChange[] => {
      const roots = opts.in ? [opts.in] : queryFiles();
      return renameKeys(roots.flatMap((root) => findKeys(root).map((u) => u.key)), from, to, opts);
    },
    toQueryOptions: (query: Query, name: string, opts: ToQueryOptionsOptions = {}): CommitChange[] => {
      const helper = `toQueryOptions('${name}')`;
      const packageName = packageFor(query.node, helper);
      // Only the React adapter exports queryOptions() in Query 4.
      if (projectOf(query.node)?.adapter !== "react") throw new Error(`${helper}: ${packageName} has no queryOptions() in Query 4; only @tanstack/react-query does`);
      return toQueryOptions(query, name, packageName, opts);
    },
  };
}
