export type onRequestError = (
  error: unknown,
  request: { path: string; method: string; headers: Record<string, string | string[] | undefined> },
  context: { routerKind: "App Router" | "Pages Router"; routePath: string; routeType: "render" | "route" | "action" | "middleware" },
) => void | Promise<void>;
