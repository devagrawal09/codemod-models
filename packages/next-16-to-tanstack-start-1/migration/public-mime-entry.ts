// Read the installed model without loading Next or the app's configuration.
// App-cwd ESM resolution follows actual pnpm/workspace links; the resolved
// manifest must live inside the selected migration root's node_modules tree.
export const NEXT_PUBLIC_MIME_PROBE = String.raw`
import { readFileSync, realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
try {
  const depth = Number(process.argv[1]);
  if (!Number.isSafeInteger(depth) || depth < 0 || depth > 64) throw new Error("unverified root");
  const root = realpathSync(resolve(process.cwd(), ...Array(depth).fill("..")));
  const manifest = realpathSync(fileURLToPath(import.meta.resolve("next/package.json")));
  const path = relative(root, manifest);
  const segments = path.split(sep);
  if (isAbsolute(path) || segments[0] === ".." || !segments.includes("node_modules") ||
      segments.at(-2) !== "next" || segments.at(-1) !== "package.json") throw new Error("unverified install");
  const pkg = JSON.parse(readFileSync(manifest, "utf8"));
  if (pkg.name === "next" && ["16.2.0", "16.3.8", "16.4.6"].includes(pkg.version))
    console.log("next-send-html-js");
} catch {}
`;
