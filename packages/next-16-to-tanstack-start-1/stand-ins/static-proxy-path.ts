import { readdirSync, statSync } from "node:fs";
import { join, posix } from "node:path";

/** Identify a dev public file without trusting the filesystem's URL spelling. */
export function devPublicPath(dir: string, base: string, pathname: string) {
  if (!pathname.startsWith("/")) return;
  let decoded: string;
  try { decoded = decodeURI(pathname); }
  catch { return; }
  const normalized = posix.normalize(decoded.replaceAll("\\", "/")).replace(/\/$/, "") || "/";
  if (base && normalized !== base && !normalized.startsWith(`${base}/`)) return;
  const local = normalized.slice(base.length);
  let file = local;
  try {
    const physical = join(dir, local);
    const info = statSync(physical, { throwIfNoEntry: false });
    if (info?.isDirectory()) {
      file = `${local.replace(/\/$/, "")}/index.html`;
      if (!statSync(join(dir, file), { throwIfNoEntry: false })?.isFile()) {
        // Vite can also assume an extensionless index; we only serve index.html.
        if (statSync(join(physical, "index"), { throwIfNoEntry: false })?.isFile()) return "noncanonical" as const;
        return;
      }
    } else if (!info?.isFile()) return;

    // stat establishes that the request might otherwise serve a file. It does
    // not establish identity on case-insensitive or normalization-insensitive disks.
    if ((decoded.replace(/\/$/, "") || "/") !== normalized) return "noncanonical" as const;
    let parent = dir;
    for (const segment of file.slice(1).split("/")) {
      if (!readdirSync(parent).includes(segment)) return "noncanonical" as const;
      parent = join(parent, segment);
    }
  } catch {
    // Could not confirm the spelling. Do not fall back to Vite's file server.
    return "noncanonical" as const;
  }
  return { path: normalized, file: base + file };
}

const withoutTrailingSlash = (pathname: string) => (pathname.endsWith("/") ? pathname.slice(0, -1) || "/" : pathname);

/**
 * Whether `pathname` names a hidden public file Next.js refuses: Next.js calls send without a `dotfiles`
 * option, so send ignores a path whose last segment starts with a dot longer than one character (its
 * `containsDotFile` only then chooses ignore); a dot directory such as `.well-known/security.txt` is served.
 * Decoded like the file server sees it, so `/%2esecret` is `.secret` too.
 */
export function hiddenPublicPath(pathname: string): boolean {
  const trimmed = pathname.replace(/\/+$/, "");
  const tail = trimmed.slice(trimmed.lastIndexOf("/") + 1);
  if (!tail.startsWith(".") && !/%2e/i.test(tail)) return false;
  const path = assetIdentity(pathname);
  const segment = path.slice(path.lastIndexOf("/") + 1);
  return segment.length > 1 && segment.startsWith(".");
}

/** Whether `pathname` names an existing hidden file under the dev or built public directory, base included. */
export function hiddenPublicFile(dir: string, base: string, pathname: string): boolean {
  return hiddenPublicPath(pathname) && devPublicPath(dir, base, pathname) !== undefined;
}

/** Next.js 16.2's answer for a hidden public file (its error path): no bytes of the file. */
export const hiddenPublicFileStatus = 500;
export const devHiddenPublicFileStatus = 400;
export function hiddenPublicFileResponse(dev = false): Response {
  return new Response(null, { status: dev ? devHiddenPublicFileStatus : hiddenPublicFileStatus, headers: { "cache-control": "no-store" } });
}

/**
 * The file a pathname names, as the asset index keys it: escapes decoded (an encoded slash kept), dot
 * and empty segments collapsed (`//admin/x` and `/admin//x` are `/admin/x` to a file server), no trailing
 * slash.
 */
export function assetIdentity(pathname: string): string {
  const path = withoutTrailingSlash(pathname);
  let decoded: string;
  try {
    decoded = path.includes("%") ? decodeURIComponent(path.replace(/%2f/gi, "%252F")) : path;
  } catch {
    decoded = path;
  }
  return posix.normalize(decoded).replace(/\/$/, "") || "/";
}

/**
 * Whether the pathname is the file's own spelling: its identity encoded back (`encodeURI`: uppercase hex,
 * as URL produces), ignoring a trailing slash (that's the trailingSlash policy's, not the file's).
 */
export function canonicalSpelling(pathname: string): boolean {
  try {
    return encodeURI(assetIdentity(pathname)) === withoutTrailingSlash(pathname);
  } catch {
    return false;
  }
}

/**
 * The public file's own path (base included, as the index keys it) when `pathname` names a public file
 * by any other spelling; undefined when it already is that spelling or names no public file. `isFile`
 * answers for an identity: the built index, or the disk in vite dev. Every public file, covered by
 * proxy.ts or not.
 */
export function canonicalPathOf(pathname: string, isFile: (identity: string) => boolean): string | undefined {
  if (!pathname.startsWith("/") || canonicalSpelling(pathname)) return undefined;
  const identity = assetIdentity(pathname);
  let path: string;
  try {
    path = encodeURI(identity);
  } catch {
    return undefined;
  }
  // Stays on this site and is itself the canonical spelling: following it never redirects again.
  if (!path.startsWith("/") || path.startsWith("//") || !canonicalSpelling(path) || !isFile(identity)) return undefined;
  return path;
}
