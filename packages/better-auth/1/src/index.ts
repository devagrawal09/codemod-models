import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";
import { contains, findAuthProjects, type AuthProject, type ProjectOptions } from "./project.ts";
import {
  authClientOf, authInstanceOf, findAccessControls, findApiCalls, findAuthClients, findAuthInstances, findClientCalls,
  findDatabaseHooks, findEndpoints, findHandlers, findPlugins, findRequestHooks, findRoles, findSessionCalls,
  findSocialProviders, isAuthInstance, optionOf, pluginsOfOwner, type ApiCall, type AuthClient, type AuthInstance, type ClientCall, type Plugin,
} from "./read.ts";
import { addPermission, addPlugin, addStatement, removeOption, removePlugin, renameApiCall, renameClientCall, setOption } from "./write.ts";
import { findMovedImports, moveImports, RENAMED_ENDPOINTS, type MovedImport } from "./moves.ts";
import { security } from "./security.ts";

export { MOVED_EXPORTS, RENAMED_ENDPOINTS } from "./moves.ts";
export type { MovedImport } from "./moves.ts";
export type { AuthProject } from "./project.ts";
export type {
  AuthInstance, AuthClient, ClientFramework, Plugin, SocialProvider, ApiCall, ClientCall, SessionCall, RequestHook,
  DatabaseHook, Endpoint, AccessControl, Role, Handler, HandlerFramework,
} from "./read.ts";
export type { AddPluginOptions } from "./write.ts";

export interface BetterAuthOptions extends ProjectOptions {}

/** A call to an endpoint 1.x renamed, and the name to use. */
export type RenamedCall = { side: "server"; call: ApiCall; to: string } | { side: "client"; call: ClientCall; to: string };

const KNOWN = new Set(["checkVersion"]);

/**
 * The Better Auth 1 model. Call it inside a step (a function step or a
 * `forEachFile` callback). It throws when a package in the target declares
 * another major of `better-auth`, unless `{ checkVersion: false }`.
 */
export function betterAuth(options: BetterAuthOptions = {}) {
  for (const key of Object.keys(options)) {
    if (!KNOWN.has(key)) throw new Error(`betterAuth(): unknown option '${key}' (known: ${[...KNOWN].join(", ")})`);
  }
  const projects = findAuthProjects(options);
  const projectOf = (node: SgNode): AuthProject | null => {
    const file = node.getRoot().relativeFilename();
    return projects.find((p) => contains(p.dir, file)) ?? null;
  };

  return {
    /**
     * What the security models need: `auth.api.getSession()` and its relatives read who is calling,
     * and the admin endpoints change users. It never checks the declared version.
     */
    security,
    /** The packages that declare `better-auth`, deepest first. */
    projects,
    projectOf,
    findAuthInstances,
    authInstanceOf,
    isAuthInstance,
    findAuthClients,
    authClientOf,
    findPlugins,
    /** The plugins of one instance or client. */
    pluginsOf: (owner: AuthInstance | AuthClient): Plugin[] => pluginsOfOwner(owner),
    /** The plugin of an instance or client by export name (`organization`), or null. */
    pluginOf: (owner: AuthInstance | AuthClient, name: string): Plugin | null => pluginsOfOwner(owner).find((p) => p.name === name) ?? null,
    optionOf,
    findSocialProviders,
    findApiCalls,
    findClientCalls,
    findSessionCalls,
    findRequestHooks,
    findDatabaseHooks,
    findEndpoints,
    findAccessControls,
    findRoles,
    findHandlers,
    /** Imports inside `node` of plugins that moved to their own package by the 1.x minor its package is on. */
    findMovedImports: (node: SgNode): MovedImport[] => {
      const project = projectOf(node);
      return project ? findMovedImports(node, [project.major, project.minor]) : [];
    },
    /** Server API and client calls inside `node` to endpoints renamed during 1.x, with their new names. */
    findRenamedCalls: (node: SgNode): RenamedCall[] => [
      ...findApiCalls(node).filter((c) => RENAMED_ENDPOINTS[c.endpoint]).map((call) => ({ call, side: "server" as const, to: RENAMED_ENDPOINTS[call.endpoint]! })),
      ...findClientCalls(node).filter((c) => RENAMED_ENDPOINTS[c.method]).map((call) => ({ call, side: "client" as const, to: RENAMED_ENDPOINTS[call.method]! })),
    ],
    setOption,
    removeOption,
    addPlugin,
    removePlugin,
    renameApiCall,
    renameClientCall,
    addPermission,
    addStatement,
    moveImports: (moves: readonly MovedImport[]): CommitChange[] => moveImports(moves),
  };
}
