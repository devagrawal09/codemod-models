// Vite config fragment: do not relocate the owning module or its private # map.
// Leave normal package tracing to Nitro, and supplement only qualified asset targets.
export const PACKAGE_IMPORT_ASSETS = String.raw`
const packageRecord = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const readPackageRecord = (file: string) => packageRecord(JSON.parse(packageFs.readFileSync(file, "utf8")));
type PackageImportAsset = { name: string; root: string; version: string; imports: Record<string, unknown>; paths: string[] };
function packageImportAssets(appPath: string, skip: readonly string[]): PackageImportAsset[] {
  // Node resolves installed modules from the physical app path. Compare both
  // with that spelling (macOS TMPDIR often starts with /var rather than /private/var).
  // Do not canonicalize node_modules separately: a link out of this tree is
  // still not one of the installed scopes we can safely ship.
  const app = packageFs.realpathSync(appPath);
  const manifest = readPackageRecord(nodePath.join(app, "package.json"));
  const out: PackageImportAsset[] = [];
  const safePath = (p: string) => p.split("/").every(part => /^[*A-Za-z0-9_][\w.*-]*$/.test(part) &&
    !/(?:credential|secret|service.account|private.key)/i.test(part) && part !== "node_modules");
  const asset = /\.(?:afm|icc|icm|otf|ttf|woff2?|json|cjs)$/i;
  const validName = (name: string) => /^(?:@[\w.-]+\/)?[\w.-]+$/.test(name) &&
    name.split("/").every(p => p !== "." && p !== "..");
  const installedRoots = new Set<string>();
  for (let dir = app;; dir = nodePath.dirname(dir)) {
    installedRoots.add(nodePath.join(dir, "node_modules"));
    if (nodePath.dirname(dir) === dir) break;
  }
  const installedWithinApp = (path: string) => [...installedRoots].some(root =>
    path.startsWith(root + nodePath.sep));
  const resolveManifest = (from: string, name: string): string | undefined => {
    if (!validName(name)) return;
    for (let dir = from;; dir = nodePath.dirname(dir)) {
      // Node skips a nested node_modules/node_modules lookup.
      if (nodePath.basename(dir) !== "node_modules") {
        const path = nodePath.join(dir, "node_modules", name, "package.json");
        if (packageFs.existsSync(path)) {
          const root = nodePath.dirname(packageFs.realpathSync(path));
          return installedWithinApp(root) ? root : undefined;
        }
      }
      if (nodePath.dirname(dir) === dir) return;
    }
  };
  type InstalledPackage = { name: string; root: string; direct: boolean; data: typeof manifest };
  const pending = Object.keys(packageRecord(manifest["dependencies"])).map(name => ({name, from: app, direct: true}));
  const seen = new Map<string, InstalledPackage>();
  const visited = new Set<string>();
  const conflicting = new Set<string>();
  const visitLimit = 4096;
  let i = 0;
  // Follow declared dependencies, not the entire node_modules tree. A server
  // external keeps its bare name, so a transitive qualifies only when every
  // observed edge and the application resolve it to the same installed copy.
  for (; i < pending.length && i < visitLimit; i++) {
    const edge = pending[i];
    if (!edge) continue;
    const root = resolveManifest(edge.from, edge.name);
    if (!root) { if (!edge.direct) conflicting.add(edge.name); continue; }
    const prev = seen.get(edge.name);
    if (prev && prev.root !== root) conflicting.add(edge.name);
    if (visited.has(root)) continue;
    visited.add(root);
    const data = readPackageRecord(nodePath.join(root, "package.json"));
    if (data["name"] !== edge.name || data["private"] === true || typeof data["version"] !== "string") {
      conflicting.add(edge.name);
      continue;
    }
    if (!prev) seen.set(edge.name, { name: edge.name, root, direct: edge.direct, data });
    for (const name of Object.keys({ ...packageRecord(data["dependencies"]), ...packageRecord(data["optionalDependencies"]), ...packageRecord(data["peerDependencies"]) })) {
      pending.push({ name, from: root, direct: false });
    }
  }
  let budget = 32 * 1024 * 1024;
  for (const { name, root: base, direct, data: packageManifest } of seen.values()) {
    if (skip.includes(name) || conflicting.has(name) ||
      (!direct && (i < pending.length || resolveManifest(app, name) !== base)) ||
      !packageManifest["imports"] || typeof packageManifest["imports"] !== "object" || Array.isArray(packageManifest["imports"])) continue;
    const imports = packageRecord(packageManifest["imports"]);
    const version = packageManifest["version"];
    if (typeof version !== "string") continue;
    const paths = new Set<string>();
    let bytes = 0;
    // Keep the actual Node map. A require-then-default pair for the same stem
    // proves the local CJS branch. This does not copy or reinterpret its ESM
    // sibling; Node and normal tracing retain their existing import behavior.
    for (const [specifier, value] of Object.entries(imports)) {
      if (!specifier.startsWith("#")) continue;
      let target = value;
      if (target !== null && typeof target === "object" && !Array.isArray(target)) {
        const entry = target as Record<string, unknown>;
        if (Object.keys(entry).join(",") !== "require,default" || typeof entry["require"] !== "string" ||
          !entry["require"].endsWith(".cjs") || entry["default"] !== entry["require"].slice(0,-4) + ".mjs") continue;
        target = entry["require"];
      }
      if (typeof target !== "string" || !target.startsWith("./")) continue;
      const file = target.slice(2);
      if (!safePath(file) || !asset.test(file)) continue;
      const dirname = nodePath.dirname(file), leaf = nodePath.basename(file);
      if (dirname.includes("*")) continue;
      const [before, after, ...rest] = leaf.split("*");
      if (rest.length || (after !== undefined) !== specifier.endsWith("*") ||
          (specifier.match(/\*/g) ?? []).length !== (after === undefined ? 0 : 1)) continue;
      const parent = nodePath.resolve(base,dirname);
      if (!packageFs.existsSync(parent) || packageFs.realpathSync(parent) !== parent || !packageFs.statSync(parent).isDirectory()) continue;
      const all: string[] = [];
      let scanned = 0;
      const list = (folder: string, prefix: string, depth: number): boolean => {
        if (depth > 4) return false;
        for (const entry of packageFs.readdirSync(folder,{withFileTypes:true})) {
          if (++scanned > 1024 || entry.isSymbolicLink()) return false;
          const rel = prefix + entry.name;
          if (entry.isDirectory()) {
            if (!safePath(rel) || !list(nodePath.join(folder,entry.name),rel + "/",depth + 1)) return false;
          } else if (entry.isFile()) all.push(rel);
          else return false;
        }
        return true;
      };
      if (after !== undefined && !list(parent,"",0)) continue;
      const candidates = after === undefined ? [leaf] : all.filter(entry =>
        entry.startsWith(before ?? "") && entry.endsWith(after) && entry.length > (before?.length ?? 0) + after.length);
      if (candidates.length === 0 || candidates.length > 128) continue;
      const proved = new Set<string>(); let mappingBytes = 0;
      const publicCjs = (path: string) => Object.values(packageRecord(packageManifest["exports"])).some((entry: unknown) =>
        entry === "./" + path || entry !== null && typeof entry === "object" && Object.hasOwn(entry, "require") &&
        (entry as { require?: unknown }).require === "./" + path);
      const add = (path: string): boolean => {
        if (proved.has(path) || paths.has(path)) return true;
        if (path.includes("*") || !safePath(path) || !asset.test(path) || proved.size + paths.size >= 128) return false;
        const absolute = nodePath.join(base,path);
        if (!packageFs.existsSync(absolute) || packageFs.realpathSync(absolute) !== absolute) return false;
        const stat = packageFs.lstatSync(absolute);
        if (!stat.isFile() || stat.size > 2*1024*1024 || bytes + mappingBytes + stat.size > Math.min(8*1024*1024,budget)) return false;
        proved.add(path); mappingBytes += stat.size;
        if (!path.endsWith(".cjs")) return true;
        // Public CJS data entry points can have generated same-package chunks.
        // Only literal relative requires are closed here; dynamic/eval or any
        // package/builtin imports leave the mapping to normal tracing or review.
        const text = packageFs.readFileSync(absolute,"utf8");
        if (/\b(?:import|eval|createRequire|__dirname|__filename)\b/.test(text) ||
            /\bprocess\s*\./.test(text)) return false;
        const requires = [...text.matchAll(/\brequire\s*\(\s*(['"])(\.\/[\w./-]+)\1\s*\)/g)];
        if (requires.length !== (text.match(/\brequire\b/g) ?? []).length) return false;
        return requires.every(match => {
          const rel = match[2]?.slice(2);
          if (rel === undefined) return false;
          if (!safePath(rel) || !rel.endsWith(".cjs")) return false;
          return add(nodePath.posix.join(nodePath.posix.dirname(path),rel));
        });
      };
      const selected = candidates.map(candidate => dirname === "." ? candidate : dirname + "/" + candidate);
      const entryPoints = selected.filter(path => !path.endsWith(".cjs") || publicCjs(path));
      const clean = entryPoints.every(add) && selected.every(path => paths.has(path) || proved.has(path));
      if (!clean) continue;
      for (const file of proved) paths.add(file);
      bytes += mappingBytes;
    }
    if (paths.size) {
      budget -= bytes;
      out.push({ name, root: base, version, imports, paths: [...paths].sort() });
    }
  }
  return out;
}
function copyPackageImportAssets(output: string, plans: readonly PackageImportAsset[]) {
  const root = packageFs.realpathSync(output);
  // Non-hoisted traced copies aren't guessed; take only Nitro's exact hoisted package
  // scope, with the same version and imports map. Unused packages do not get copied.
  for (const plan of plans) {
    const dest = nodePath.join(root,"node_modules",plan.name);
    const metadata = nodePath.join(dest,"package.json");
    if (!packageFs.existsSync(metadata)) continue;
    if (packageFs.realpathSync(metadata) !== metadata) throw new Error("Runtime package imports: unexpected output link for " + plan.name);
    const json = readPackageRecord(metadata);
    if (json["name"] !== plan.name || json["version"] !== plan.version || JSON.stringify(json["imports"]) !== JSON.stringify(plan.imports))
      throw new Error("Runtime package imports: traced scope changed for " + plan.name);
    for (const name of plan.paths) {
      const source = nodePath.join(plan.root,name);
      const target = nodePath.join(dest,name);
      if (packageFs.realpathSync(source) !== source) throw new Error("Runtime package imports: input link for " + name);
      if (packageFs.existsSync(target)) {
        if (packageFs.realpathSync(target) !== target || !packageFs.readFileSync(source).equals(packageFs.readFileSync(target)))
          throw new Error("Runtime package imports: output already contains different bytes for " + name);
        continue;
      }
      const folder = nodePath.dirname(target);
      // Validate existing parents before mkdir; never follow a traced output symlink.
      for (let parent = folder; parent !== dest; parent = nodePath.dirname(parent)) {
        const stat = packageFs.lstatSync(parent,{ throwIfNoEntry:false });
        if (stat && !stat.isDirectory()) throw new Error("Runtime package imports: unsafe output directory for " + name);
      }
      packageFs.mkdirSync(folder,{recursive:true});
      packageFs.copyFileSync(source,target,packageFs.constants.COPYFILE_EXCL);
      console.log("[package imports] copied " + plan.name + "/" + name);
    }
  }
}
`;
