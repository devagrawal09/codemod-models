import type { AppRouterApp, AppRouterFile } from "./app-router.ts";
import { configMembers, configOptionOf, configRoutesOf, readConfig } from "./config.ts";
import { parseFile } from "./syntax.ts";
import { urlPath } from "./paths.ts";
import { appOf } from "./project.ts";

/** The URL keys used by Next 16's link.d.ts, not the page-props keys. Never
 * load a config or reuse a possibly stale .next directory to fill a gap. */
export function typedRouteKeys(app: AppRouterApp, entries: readonly AppRouterFile[], otherRoutes: boolean):
  { keys: string[] } | { reason: string } {
  if (!app.configFile || app.inheritedConfigFile || app.pageExtensionsUnknown || app.pageExtensionsAssumed)
    return { reason: "typedRoutes or the route extensions are not proved" };
  const config = readConfig(parseFile(app.configFile).root(), app.configFile);
  if (!config || config.shape !== "object" || config.wrappers.length ||
      configOptionOf(config, "typedRoutes")?.value !== true)
    return { reason: "typedRoutes is disabled or not a proved literal true" };
  if (configMembers(config.node).some(member => member.kind() === "spread_element"))
    return { reason: "a config spread may override the visible route rules" };
  if (otherRoutes || appOf(app.manifest, { checkVersion: false }).pagesDir ||
      configOptionOf(config, "pageExtensions") || configOptionOf(config, "experimental"))
    return { reason: "the complete Next link inventory is not proved" };
  const keys = new Set<string>();
  for (const entry of entries) {
    if (entry.kind !== "route" && entry.kind !== "page") continue;
    if (entry.file.includes("%") || !/\.(tsx?|mdx?)$/.test(entry.file) || entry.segments.some(segment =>
      !["group", "static", "dynamic", "catchAll", "optionalCatchAll"].includes(segment.kind) ||
      (segment.kind === "static" && !/^[\w.-]+$/.test(segment.name))))
      return { reason: "a route has unsupported segments or file extensions" };
    keys.add(urlPath(entry.segments));
  }
  for (const kind of ["redirects", "rewrites"] as const) {
    if (!configOptionOf(config, kind)) continue;
    const rules = configRoutesOf(config, kind);
    const unknown = { reason: `${kind} are not a literal list of simple source paths` };
    if (!Array.isArray(rules)) return unknown;
    for (const rule of rules) {
      if (!rule || typeof rule.source !== "string" || !/^\/(?:[\w.-]+|:\w+)(?:\/(?:[\w.-]+|:\w+))*$/.test(rule.source)) return unknown;
      keys.add(rule.source.replace(/:(\w+)/g, "[$1]"));
    }
  }
  return keys.size ? { keys: [...keys].sort() } : { reason: "no typed routes were found" };
}
