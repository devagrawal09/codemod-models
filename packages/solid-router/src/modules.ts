export const ROUTER = "@solidjs/router";

/** 1.x exports renamed in 2.x, used the same way at the call site. */
export const RENAMED: Record<string, string> = {
  useCurrentMatches: "useRouteMatches",
  cache: "query",
  action: "formAction",
  Action: "FormAction",
};

/** 1.x exports that moved to `@solidjs/web`, with their name there. */
export const MOVED_TO_WEB: Record<string, string> = {
  redirect: "redirect",
  reload: "reload",
  json: "respond",
};

/**
 * 1.x exports with no 2.x export of that name, and the helper that migrates
 * their uses. `migrateImports` drops one once every use of it can migrate.
 */
export const REMOVED: Record<string, string> = {
  Router: "migrateRouter",
  HashRouter: "migrateRouter",
  MemoryRouter: "migrateRouter",
  StaticRouter: "migrateRouter",
  Route: "migrateRouter",
  A: "migrateLink",
  Navigate: "migrateNavigate",
  createAsync: "migrateCreateAsync",
  createAsyncStore: "(none: read query() results with createProjection or createOptimisticStore)",
  useSubmission: "(none: in-flight state moves to optimistic primitives fed by .onSubmit())",
  createMemoryHistory: "(none: pass memoryHistory() to createRouter)",
  createRouter: "(none: 1.x's integration factory; 2.x's createRouter takes a route config)",
};

/** Removed exports without a helper: `migrateImports` throws on these. */
export const UNMIGRATABLE = Object.keys(REMOVED).filter((name) => REMOVED[name]!.startsWith("(none"));
