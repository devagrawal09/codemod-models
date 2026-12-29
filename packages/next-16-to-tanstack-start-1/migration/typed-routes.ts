import { next, type AppRouterApp, type AppRouterFile } from "@codemod-models/next-16";
import type { FromStep } from "./shared.ts";

/** Only the Route type itself: Link and navigation still use the target's APIs. */
export function routeContract(app: AppRouterApp, entries: FromStep<AppRouterFile[]>, otherRoutes: boolean) {
  const facts = next().typedRouteKeys(app, entries as AppRouterFile[], otherRoutes);
  const banner = "\n// Next Route contract at migration time. Update it when routes change.\n";
  if ("reason" in facts) return {
    // Next's pre-typegen stub (dist/types.d.ts) accepts an unused generic.
    text: banner + "export type Route<Path = unknown> = [Path] extends [unknown] ? string & NonNullable<unknown> : never;\n",
    warning: `Route from "next" uses Next's pre-typegen string fallback because ${facts.reason}. Links typed as Route are not checked against your routes. Replace it with a checked app route union or TanStack Router's typed links.`,
  };
  const fixed = [], patterns = [];
  for (const key of facts.keys) {
    if (!key.includes("[")) fixed.push(JSON.stringify(key));
    else patterns.push("`" + key.split("/").map(part =>
      part.startsWith("[[...") ? "${RouteOptional<T>}" : part.startsWith("[...") ? "${RouteRest<T>}" :
        part.startsWith("[") ? "${RoutePart<T>}" : part).join("/") + "`");
  }
  const helpers = [
    'type RouteTail = `?${string}` | `#${string}`;',
    `type RouteFixed = ${fixed.join(" | ") || "never"};`,
  ];
  if (patterns.length) {
    helpers.push('type RouteOptional<T extends string> = T extends `${string}${RouteTail}` ? never : T;');
    if (patterns.some(path => /Route(Rest|Part)</.test(path)))
      helpers.push('type RouteRest<T extends string> = T extends "" ? never : RouteOptional<T>;');
    if (patterns.some(path => path.includes("RoutePart<")))
      helpers.push('type RoutePart<T extends string> = T extends `${string}/${string}` ? never : RouteRest<T>;');
    helpers.push(`type RoutePattern<T extends string> = ${patterns.join(" | ")};`);
  }
  const dynamic = patterns.length ? ' | (T extends `${RoutePattern<infer Path>}${"" | RouteTail}` ? [Path] extends [string] ? T : never : never)' : " | Extract<T, never>";
  return { text: banner + helpers.join("\n") + `\nexport type Route<T extends string = string> = ` +
    'RouteFixed | RouteTail | `${string}:${string}` | `${RouteFixed}${RouteTail}`' + dynamic + ";\n", warning: null };
}
