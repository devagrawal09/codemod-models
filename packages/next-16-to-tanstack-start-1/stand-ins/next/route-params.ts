// Next.js's route params, as each kind of Next.js code receives them. Written by the Next.js to TanStack Start codemod.
//
// TanStack Router decodes every param with decodeURIComponent (a splat as one string) before any route code reads it,
// so `/one/..%2Fadmin` gives `slug: "../admin"`, and a splat's `a%2Fb/c` and `a/b/c` come out the same. Next.js
// splits a catch-all on the path's own `/` first and decodes each item; pages, layouts and useParams() then get
// each item encoded again (next/dist/shared/lib/router/utils/get-dynamic-param.js); route handlers, generateMetadata
// and generateViewport get the decoded item (next/dist/lib/metadata/resolve-metadata.js reads the match as it is). So a page's one-segment param never holds a `/` or a backslash, as under Next.js.
//
// The items come from the encoded path the router matched, and only when they decode to the router's own params;
// otherwise (no path, or one that isn't this match's) from the router's params, split on `/` for a catch-all.

/** How TanStack's params hold a Next.js param: a `$name` segment, the splat, the splat of `[[...x]]`, or not at all. */
export type ParamKind = "param" | "splat" | "optionalSplat" | "none";

/** Each Next.js param of a route: its name, how TanStack holds it, and its segment's index in the route's path. */
export type ParamSpec = readonly (readonly [name: string, kind: ParamKind, index: number])[];

export type NextParams = Record<string, string | string[] | undefined>;

function decodeAll(items: readonly string[]): string[] | null {
  try {
    return items.map((item) => decodeURIComponent(item));
  } catch {
    return null;
  }
}

/**
 * Next.js's params for a match: `form` "page" for pages, layouts and useParams() (each item encoded), "metadata"
 * for generateMetadata and generateViewport and "handler" for route handlers (each item decoded). `path` is the matched path without the basePath,
 * as the router read it.
 */
export function nextParams(params: Record<string, unknown>, path: string | null | undefined, spec: ParamSpec, form: "page" | "metadata" | "handler"): NextParams {
  const parts = typeof path === "string" && path.startsWith("/") ? path.slice(1).split("/") : [];
  if (parts.at(-1) === "") parts.pop();
  const out: NextParams = {};
  for (const [name, kind, index] of spec) {
    if (kind === "none") {
      out[name] = undefined;
      continue;
    }
    const held = kind === "param" ? params[name] : params["_splat"];
    const value = typeof held === "string" ? held : "";
    if (kind === "optionalSplat" && !value) {
      out[name] = undefined;
      continue;
    }
    const raw = kind === "param" ? parts.slice(index, index + 1) : parts.slice(index);
    const fromPath = raw.length ? decodeAll(raw) : null;
    const items = fromPath && fromPath.join("/") === value ? fromPath : kind === "param" ? [value] : value.split("/");
    const shaped = form === "page" ? items.map((item) => encodeURIComponent(item)) : items;
    out[name] = kind === "param" ? shaped[0] : shaped;
  }
  return out;
}

/** Original group and literal names, with one reference per dynamic folder. */
export type SegmentSpec = readonly (string | readonly [name: string])[];

/** Next's page params are already encoded. A catch-all is one selection, not one per URL part. */
export function selectedSegments(spec: SegmentSpec, params: NextParams): string[] {
  const segments: string[] = [];
  for (const part of spec) {
    const value = typeof part === "string" ? part : params[part[0]];
    if (value !== undefined) segments.push(Array.isArray(value) ? value.join("/") : value);
  }
  return segments;
}
