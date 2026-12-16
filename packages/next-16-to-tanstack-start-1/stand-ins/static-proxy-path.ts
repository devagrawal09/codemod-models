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
