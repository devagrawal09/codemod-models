// The selected app's package resolution belongs to Node, not the workflow
// interpreter. This data-only probe runs in that app directory while Next is
// still installed. It must not execute the resolved package or app code.
export const NEXT_PUBLIC_MIME_PROBE = String.raw`
import { createHash } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

function read(dir, name, max) {
  const file = resolve(dir, name);
  if (realpathSync(file) !== file) throw Error("unverified package file");
  const info = statSync(file);
  if (!info.isFile() || info.size > max) throw Error("unverified package file");
  return readFileSync(file, "utf8");
}

try {
  const depth = Number(process.argv[1]);
  if (!Number.isSafeInteger(depth) || depth < 0 || depth > 64) throw Error("unverified root");
  const root = realpathSync(resolve(process.cwd(), ...Array(depth).fill("..")));
  const manifest = realpathSync(fileURLToPath(import.meta.resolve("next/package.json")));
  const path = relative(root, manifest);
  const segments = path.split(sep);
  if (isAbsolute(path) || segments[0] === ".." || !segments.includes("node_modules") ||
      segments.at(-2) !== "next" || segments.at(-1) !== "package.json") throw Error("unverified install");
  const dir = dirname(manifest);
  const pkg = JSON.parse(read(dir, "package.json", 256 * 1024));
  if (pkg.name !== "next" || typeof pkg.version !== "string" || !/^16\./.test(pkg.version))
    throw Error("not Next 16");

  const adapter = read(dir, "dist/server/serve-static.js", 32 * 1024);
  // Verify Next's adapter still delegates to its bundled send, and that the only
  // MIME overrides are the proved image entries (not .html or .js).
  if (!adapter.includes('require("next/dist/compiled/send")') ||
      !adapter.includes("(0, _send.default)(req, path, opts).on('directory'")) throw Error("unverified adapter");
  const overrides = [...adapter.matchAll(/_send\.default\.mime\.define\(\{([^}]+)\}\);/g)];
  if (overrides.length !== 1 ||
      overrides[0][1].replace(/\s+/g, "") !== "'image/avif':['avif'],'image/x-icns':['icns'],'image/jxl':['jxl'],'image/heic':['heic']") {
    throw Error("unverified MIME overrides");
  }
  const bundle = read(dir, "dist/compiled/send/index.js", 256 * 1024);
  // mime@1.6.0 defines the exact table and UTF-8 spelling. Fingerprint the known
  // compiled implementation, normalizing only the ncc entry ID at its binding
  // and its matching call. Package versions never stand in for that proof.
  const normalized = bundle.replace(/\b([0-9]+)(:\(e,t,a\)=>\{"use strict";\n\/\*!\n \* send\n)([\s\S]*?\bvar a=__nccwpck_require__\()\1(\);module\.exports=a\}\)\(\);)$/,
    (_whole, _entry, binding, code, tail) => "0" + binding + code + "0" + tail);
  const digest = createHash("sha256").update(normalized).digest("hex");
  if ([
    "a682402e69b9de53e73da9e7c121e99dca9d72c3830e641f3376db30aef04ac5",
    "70292e7a210f47d4561712a10f47a8453da19d3a2f787a93f845321fa4b33078",
  ].includes(digest)) console.log("next-send-html-js");
} catch {}
`;
