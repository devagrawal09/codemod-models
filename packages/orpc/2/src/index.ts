import { parse, type Lookup, type SgNode } from "codemod/ast-grep";
import { lookup } from "codemod/semantic";
import { files } from "codemod/files";
import type { CommitChange } from "codemod/workflow";
import { apiOf, findApiUses, importsOrpc } from "./bindings.ts";
import { chainOf } from "./builders.ts";
import {
  clientAt, clientOf, findClientCalls, findClients, findHandlers, findLinks, findPlugins, routerOfClient, type ClientCall,
} from "./clients.ts";
import { findErrorDefinitions, findErrors } from "./errors.ts";
import { findMiddlewares, findProcedures, openapiPluginOf, procedureAt, procedureOf, type Procedure } from "./procedures.ts";
import { contains, findOrpcProjects, type OrpcProject, type ProjectOptions } from "./project.ts";
import { entryAt, findRouters, lazyRouterOf, procedureValueOf, proceduresOf, routerObjectOf, routerOf, type Router } from "./routers.ts";
import { where } from "./syntax.ts";
import { addMiddleware, renameCallSegment, renameEntry, renameErrorCodes, setRoute } from "./write.ts";

export { CORE } from "./project.ts";
export type { OrpcProject } from "./project.ts";
export type { Api } from "./bindings.ts";
export type { Chain, Step, BuilderKind } from "./builders.ts";
export type { Procedure, Middleware } from "./procedures.ts";
export type { Router, RouterEntry, RouterProcedure, EntryKind } from "./routers.ts";
export type { Client, ClientApi, ClientCall, Link, Handler, Plugin } from "./clients.ts";
export type { ThrownError, ErrorDefinition } from "./errors.ts";
export { BUILDER_METHODS } from "./builders.ts";
export { CLIENT_FACTORIES, UTILS_METHODS } from "./clients.ts";

export interface OrpcOptions extends ProjectOptions {}

const KNOWN = new Set(["checkVersion"]);
const SOURCE = /\.(tsx?|jsx?|mts|cts|mjs|cjs)$/;

/** A call of a client path, with the procedure it reaches. */
export interface CallMeta {
  path: string[];
  method: string | null;
}

/**
 * The oRPC 2 model. Call it inside a step (a function step or a
 * `forEachFile` callback). Reads follow builders, routers and clients across
 * files; edits return changes and never commit.
 */
export function orpc(options: OrpcOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!KNOWN.has(key)) throw new Error(`orpc(): unknown option '${key}' (known: ${[...KNOWN].join(", ")})`);
  }
  const projects = findOrpcProjects(options);
  const projectOf = (node: SgNode): OrpcProject | null => {
    const file = node.getRoot().relativeFilename();
    return projects.find((p) => contains(p.dir, file)) ?? null;
  };

  let scanned: SgNode[] | null = null;
  /** Every source file of the oRPC packages (or the whole target when none declares oRPC) that imports oRPC, parsed once per model. */
  const orpcFiles = (): SgNode[] => {
    if (scanned) return scanned;
    const dirs = projects.length ? projects.map((p) => p.dir) : ["."];
    const seen = new Set<string>();
    scanned = [];
    for (const dir of dirs) {
      for (const path of files.list(dir === "." ? "**/*" : `${dir}/**/*`)) {
        if (!SOURCE.test(path) || path.includes("node_modules/") || path.endsWith(".d.ts") || seen.has(path)) continue;
        seen.add(path);
        const text = files.read(path);
        if (!text.includes("@orpc/") && !text.includes("orpc")) continue;
        const root = parse({ text, path }).root();
        if (importsOrpc(root) || findClients(root).length || findClientCalls(root).length) scanned.push(root);
      }
    }
    return scanned;
  };

  const routerObjectOfCall = (call: ClientCall): SgNode | null => routerOfClient(call.client);

  /** The procedure a client call reaches through the client's router, or null (a partial path, or a router it can't follow). */
  const procedureOfCall = (call: ClientCall): Procedure | null => {
    const router = routerObjectOfCall(call);
    const entry = router ? entryAt(router, call.path) : null;
    return entry?.kind === "procedure" ? procedureValueOf(entry.valueNode) : null;
  };

  const allCalls = (within?: SgNode): ClientCall[] => (within ? [within] : orpcFiles()).flatMap((root) => findClientCalls(root));

  /** Procedure → the client calls that reach it, across the oRPC files (or inside `within`). */
  const callsLookup = (within?: SgNode): Lookup<SgNode, SgNode, CallMeta> => {
    const edges: [SgNode, SgNode, CallMeta][] = [];
    for (const call of allCalls(within)) {
      const procedure = procedureOfCall(call);
      if (procedure) edges.push([procedure.node, call.node, { path: call.path, method: call.method }]);
    }
    return lookup(edges);
  };

  /** The routers clients and handlers serve, across the oRPC files: the roots procedure paths start from. */
  const findRootRouters = (): Router[] => {
    const seen = new Set<string>();
    const out: Router[] = [];
    for (const root of orpcFiles()) {
      const objects = [...findClients(root).map((c) => routerOfClient(c)), ...findHandlers(root).map((h) => routerObjectOf(h.routerNode))];
      for (const object of objects) {
        if (!object || seen.has(object.key())) continue;
        seen.add(object.key());
        out.push(routerOf(object)!);
      }
    }
    return out;
  };

  const callersOf = (procedure: Procedure, within?: SgNode): ClientCall[] =>
    allCalls(within).filter((call) => procedureOfCall(call)?.node.equals(procedure.node));

  return {
    /** The packages that declare oRPC 2. */
    projects,
    projectOf,
    apiOf,
    findApiUses,
    importsOrpc,
    /** Every source file of the oRPC packages that uses oRPC, parsed. */
    orpcFiles,
    chainOf,
    findProcedures,
    procedureAt,
    procedureOf,
    openapiPluginOf,
    findMiddlewares,
    findRouters,
    routerOf,
    routerObjectOf,
    lazyRouterOf,
    proceduresOf,
    entryAt,
    findRootRouters,
    findClients,
    clientAt,
    clientOf,
    /** The router object a client calls, through its type or the router it wraps. */
    routerOfClient,
    findClientCalls,
    procedureOfCall,
    callsLookup,
    callersOf,
    findLinks,
    findHandlers,
    findPlugins,
    findErrors,
    findErrorDefinitions,
    setRoute,
    addMiddleware,
    /**
     * Renames the router key at `path` (`["planet", "find"]`) to `to`, and the
     * same segment in every client call that reaches that router, across the
     * oRPC files (or inside `in` only).
     */
    renameProcedure: (router: Router | SgNode | null | undefined, path: readonly string[], to: string, opts: { in?: SgNode } = {}): CommitChange[] => {
      if (!router) throw new Error(`renameProcedure(): no router given for '${path.join(".")}'`);
      const entry = entryAt(router, path);
      if (!entry) throw new Error(`renameProcedure(): no key '${path.join(".")}' in the router at ${where("entries" in router ? router.node : router)}`);
      const object = "entries" in router ? router.node : routerObjectOf(router);
      const changes = [renameEntry(entry, to)];
      for (const call of allCalls(opts.in)) {
        if (call.path.length < path.length || !path.every((k, i) => call.path[i] === k)) continue;
        const target = routerObjectOfCall(call);
        if (target && object && target.equals(object)) changes.push(renameCallSegment(call, path.length - 1, to));
      }
      return changes;
    },
    /** Renames an error code in every `.errors({...})`, `new ORPCError(...)` and `errors.CODE(...)` of the oRPC files (or inside `in`). */
    renameErrorCode: (from: string, to: string, opts: { in?: SgNode } = {}): CommitChange[] => {
      const roots = opts.in ? [opts.in] : orpcFiles();
      return renameErrorCodes(roots.flatMap(findErrorDefinitions), roots.flatMap(findErrors), from, to);
    },
  };
}

export type Orpc = ReturnType<typeof orpc>;
