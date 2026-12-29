// Next's static image module is an object, not Vite's URL string. Only the
// migration's explicitly marked ES module imports opt in to this adapter.
import { dirname, extname, isAbsolute, join, relative, sep } from "node:path";

import { createIdResolver, normalizePath, type Plugin } from "vite";

const marker = "?next-static-image";
const virtualPrefix = "\0next-to-start:static-image:";
const imageTypes = new Map([
  [".png", "png"], [".jpg", "jpg"], [".jpeg", "jpg"], [".gif", "gif"],
  [".svg", "svg"], [".ico", "ico"], [".avif", "avif"], [".bmp", "bmp"], [".webp", "webp"],
]);

function unsafeSegment(segment: string): boolean {
  return (segment.startsWith(".") && segment !== "." && segment !== "..") || segment.toLowerCase() === "node_modules";
}

function localRelative(root: string, file: string): string | undefined {
  const path = relative(root, file);
  if (!path || path === ".." || path.startsWith(`..${sep}`) || isAbsolute(path) ||
      path.split(sep).some(unsafeSegment) || /[?#%\\\p{Cc}]/u.test(path.split(sep).join("/"))) return;
  return path;
}

// Checking only the endpoints would allow a link to enter (then leave) a
// forbidden directory. Follow each hop within the app before reading bytes.
async function followsLocalLinks(root: string, realRoot: string, path: string, target: string): Promise<boolean> {
  if (join(realRoot, path) === target) return true;
  const { lstat, readlink } = await import("node:fs/promises");
  let dir = realRoot;
  let parts = normalizePath(path).split("/");
  let links = 0;
  while (parts.length > 0) {
    const [part, ...rest] = parts;
    parts = rest;
    if (!part || part === ".") continue;
    if (unsafeSegment(part) || /[?#%\\\p{Cc}]/u.test(part) || (part === ".." && dir === realRoot)) return false;
    const at = join(dir, part);
    if (!(await lstat(at)).isSymbolicLink()) {
      dir = at;
      continue;
    }
    if (++links > 40) return false;
    let link = (await readlink(at)).split(sep).join("/");
    if (isAbsolute(link)) {
      const base = [normalizePath(realRoot), normalizePath(root)].find(base => link === base || link.startsWith(`${base}/`));
      if (!base) return false;
      dir = realRoot;
      link = link.slice(base.length + 1);
    } else {
      dir = dirname(at);
    }
    parts = [...link.split("/"), ...parts];
  }
  return dir === target;
}

export function staticImages({ proxyAssets = false } = {}): Plugin {
  let root: string;
  let realRoot: string;
  let publicDir: string;
  let resolveFile: ReturnType<typeof createIdResolver>;
  const files = new Map<string, string>();
  const urls = new Map<string, string>();
  const guardedFiles = new Map<string, Set<string>>();

  return {
    name: "next-to-start:static-images",
    enforce: "pre",
    hotUpdate({ file, modules }) {
      // The dev proxy serves bytes through a virtual module, so Vite has no
      // file edge to invalidate the wrapper containing the old dimensions.
      const wrappers = guardedFiles.get(normalizePath(file));
      if (!wrappers) return;
      const affected = new Set(modules);
      for (const id of wrappers) {
        const wrapper = this.environment.moduleGraph.getModuleById(id);
        if (wrapper) affected.add(wrapper);
      }
      return [...affected];
    },
    async configResolved(config) {
      root = config.root;
      const { realpath } = await import("node:fs/promises");
      realRoot = await realpath(root);
      publicDir = config.publicDir;
      // Resolve with Vite's aliases and tsconfig paths, but keep the original
      // path so a symlink in a hidden directory cannot disguise that path.
      resolveFile = createIdResolver(config, { preserveSymlinks: true, tryIndex: false });
    },
    resolveId: {
      order: "pre",
      async handler(source, importer, options) {
        if (!importer) return;
        // Pin only our generated ?url import to its asset id. In particular
        // Vite's root resolution must not shadow a selected public file.
        if (urls.get(importer) === source) return source;
        if (!source.endsWith(marker) || (options.kind && options.kind !== "import-statement" && options.kind !== "dynamic-import")) return;
        const specifier = source.slice(0, -marker.length);
        if (!specifier || /[?#]/.test(specifier)) return;
        const from = importer.split(/[?#]/, 1)[0];
        // CSS URLs, virtual modules, config entry points and installed packages
        // are not migrated source modules.
        if (!from || !/\.(?:[cm]?[jt]sx?|mdx)$/i.test(from) || !isAbsolute(from) ||
            !(localRelative(root, from) ?? localRelative(realRoot, from))) return;
        const reject = (reason: string): never => this.error(`Cannot import Next static image ${JSON.stringify(specifier)}: ${reason}`);
        // Vite can re-enter with an absolute alias target. A dot directory
        // above the app is not a hidden path inside it. Don't normalize away
        // traversal components; validate the resolved file independently.
        const base = [normalizePath(root), normalizePath(realRoot)].find(dir => specifier.startsWith(`${dir}/`));
        const request = base ? specifier.slice(base.length + 1) : specifier;
        if (/^[a-z][a-z\d+.-]*:/i.test(request) || specifier.startsWith("//") ||
            specifier.startsWith("/@fs/") || /[%\\\p{Cc}]/u.test(specifier) ||
            request.split("/").some(unsafeSegment) || Object.keys(options.attributes ?? {}).length > 0) {
          return reject("expected an unqualified local image module");
        }
        const file = await resolveFile(this.environment, specifier, from);
        if (!file || !isAbsolute(file)) return reject("no local file resolved");
        const path = localRelative(root, file) ?? localRelative(realRoot, file);
        if (!path) return reject("the file must be inside the app, outside hidden directories and node_modules");
        if (!imageTypes.has(extname(path).toLowerCase())) return reject("unsupported image extension");
        const prefix = proxyAssets && publicDir && localRelative(publicDir, file)
          ? "\0next-to-start:public-image-static:" : virtualPrefix;
        const id = prefix + Buffer.from(file).toString("base64url");
        files.set(id, file);
        return id;
      },
    },
    async load(id) {
      const file = files.get(id);
      if (!file) return;
      const reject = (reason: string): never => this.error(`Cannot load Next static image ${JSON.stringify(file)}: ${reason}`);
      const { constants, open, realpath, stat } = await import("node:fs/promises");
      const target = await realpath(file).catch(() => undefined);
      const expectedType = imageTypes.get(extname(file).toLowerCase());
      const targetPath = target && localRelative(realRoot, target);
      const originalPath = localRelative(root, file) ?? localRelative(realRoot, file);
      if (!target || !targetPath || !originalPath || imageTypes.get(extname(target).toLowerCase()) !== expectedType ||
          !await followsLocalLinks(root, realRoot, originalPath, target)) {
        return reject("the real file must be an image of the expected type inside the app, outside hidden directories and node_modules");
      }
      if (!(await stat(target)).isFile()) return reject("expected a regular image file");
      // Reuse Vite's built-in asset loader (base, publicDir, hashing and
      // inlining). An import of an image under publicDir uses its public URL.
      const publicPath = publicDir && (localRelative(publicDir, file) ?? localRelative(publicDir, target));
      const targetId = normalizePath(target);
      // A proxy may rewrite the ordinary public URL. For imported public
      // images use the same dev allowlist and build asset pipeline as an
      // unmarked ES import. Never register unimported public files.
      const guarded = proxyAssets && publicPath;
      if (publicDir && (!publicPath || guarded)) {
        // The public middleware can serve a different file at the dev URL;
        // the asset loader can also interpret a leading slash as a public id.
        // Don't emit dimensions paired with either of those other files.
        const publicShadows = [
          ...(this.environment.mode === "dev" ? [join(publicDir, targetPath)] : []),
          ...(targetId.startsWith("/") ? [join(publicDir, targetId)] : []),
        ];
        for (const shadow of publicShadows) {
          if ((await stat(shadow).catch(() => undefined))?.isFile() && await realpath(shadow) !== target) {
            return reject("a different public file shadows the Vite asset URL");
          }
        }
      }
      // Vite can inline a small public SVG even in dev. Its virtual ?url
      // module can then keep old bytes after the dimensions have changed.
      // With a proxy, even small imports need a build URL outside the matcher.
      const noInline = guarded || (publicPath && expectedType === "svg" && this.environment.mode === "dev");
      const query = noInline ? "?url&no-inline" : "?url";
      const useDevGuard = guarded && this.environment.mode === "dev";
      const asset = useDevGuard ? targetId : `${publicPath && !guarded ? `/${normalizePath(publicPath)}` : targetId}${query}`;
      let bytes: Buffer;
      const handle = await open(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
      try {
        if (!(await handle.stat()).isFile()) return reject("expected a regular image file");
        bytes = await handle.readFile();
      } finally {
        await handle.close();
      }
      // Avoid loading image decoders just to evaluate the Vite config.
      const { imageSize } = await import("image-size");
      let dimensions: ReturnType<typeof imageSize>;
      try {
        dimensions = imageSize(bytes);
      } catch {
        return reject("could not read image dimensions");
      }
      const { type, width, height } = dimensions;
      if (type !== expectedType || !Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
        return reject("image bytes do not match the extension or have no intrinsic dimensions");
      }
      this.addWatchFile(file);
      if (target !== file) this.addWatchFile(target);
      if (useDevGuard) {
        for (const path of [normalizePath(file), targetId]) {
          const ids = guardedFiles.get(path) ?? new Set<string>();
          ids.add(id);
          guardedFiles.set(path, ids);
        }
      } else urls.set(id, asset);
      return {
        code: `import src from ${JSON.stringify(asset)};\nexport default { src, width: ${width}, height: ${height} };`,
        moduleType: "js",
      };
    },
  };
}
