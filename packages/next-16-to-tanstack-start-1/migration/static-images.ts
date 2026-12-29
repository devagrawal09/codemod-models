// Destination policy: only mark imports the new Vite plugin can own.
import { files } from "codemod/files";
import { parse, type SgNode } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";
import { next, stringValue, type AppRouterApp, type Flag } from "@codemod-models/next-16";
import { fromApp, inApp, specifierStrings } from "./shared.ts";

type Paths = Readonly<Record<string, readonly string[]>>;
export type StaticImages = {
  sites: Record<string, number[]>;
  flagged: Flag[];
};

/** A single explicit paths target or a relative asset under this app. No
 * package resolution, fallback targets, index inference or directory escape. */
function ownedAsset(app: AppRouterApp, file: string, specifier: string, paths: Paths, assets: ReadonlySet<string>) {
  if (specifier.startsWith("#")) return false;
  let parts = fromApp(app, file).split("/").slice(0, -1);
  let path = specifier;
  if (!/^\.\.?\//.test(path)) {
    if (path.startsWith(".")) return false;
    const candidates = Object.entries(paths).flatMap(([pattern, targets]) => {
      const [prefix, suffix, extra] = pattern.split("*");
      const match = suffix === undefined ? specifier === pattern
        : prefix && extra === undefined && specifier.startsWith(prefix) && specifier.endsWith(suffix) && specifier.length >= prefix.length + suffix.length;
      if (!match) return [];
      const target = targets[0];
      if (!target?.startsWith("./") || targets.length !== 1 || pattern.split("*").length !== target.split("*").length) return [null];
      return [suffix === undefined ? target : target.replace("*", () => specifier.slice(prefix!.length, specifier.length - suffix.length))];
    });
    if (candidates.length !== 1 || !candidates[0]) return false;
    path = candidates[0];
    parts = [];
  }
  for (const part of path.split("/")) {
    if (part === ".") continue;
    if (part === "..") { if (!parts.pop()) return false; }
    else if (!part || part.startsWith(".") || part === "node_modules" || /[%*?#:\\]/.test(part)) return false;
    else parts.push(part);
  }
  return assets.has(inApp(app, parts.join("/")));
}

export function planStaticImages(app: AppRouterApp, sources: readonly string[], paths: Paths): StaticImages {
  const flagged: Flag[] = [];
  const sites: Record<string, number[]> = {};
  const collisions: Flag[] = [];
  const declared = new Set<string>();
  const scripts: [string, string][] = [];
  for (const file of sources) {
    const text = files.read(file);
    if (!/\.(?:png|jpe?g|gif|webp|avif|ico|bmp|svg)\b/i.test(text)) continue;
    for (const match of text.matchAll(/\bdeclare\s+module\s+["'][^"']*\.(png|jpe?g|gif|webp|avif|ico|bmp|svg)["']/gi))
      declared.add(match[1]!.toLowerCase());
    if (!/\.d\.[cm]?ts$/.test(file)) scripts.push([file, text]);
  }
  if (!scripts.length) return { sites, flagged };
  const stock = next().stockImageLoader(app);
  // exists() also accepts directories such as photo.png/index.ts.
  const assets = new Set(files.list(inApp(app, "**/*")).filter(path => /\.(?:png|jpe?g|gif|webp|avif|ico|bmp|svg)$/i.test(path)));
  const pkg = JSON.parse(files.read(app.manifest));
  const size = pkg.dependencies?.["image-size"] ?? pkg.devDependencies?.["image-size"];
  for (const [file, text] of scripts) {
    const root = parse({ path: file, text, language: /\.[cm]?ts$/.test(file) ? "typescript" : "tsx" }).root();
    if (text.includes("next-static-image")) {
      for (const literal of specifierStrings(root)) {
        const request = stringValue(literal);
        if (request && /^[^?#]+\.(?:png|jpe?g|gif|webp|avif|ico|bmp|svg)\?next-static-image$/i.test(request) && request.endsWith("?next-static-image"))
          collisions.push({ file, line: literal.range().start.line + 1,
            why: `The authored image request ${request} uses the migration's ?next-static-image marker. The generated image loader or test resolver can change its meaning. Give the authored query and its loader a distinct name and verify the import in both builds and tests.` });
      }
    }
    const { imports, unknowns } = next().findStaticImageModules(root);
    for (const { line, why } of unknowns) flagged.push({ file, line, why: `${why}; check the URL and intrinsic dimensions after building` });
    for (const { literal, specifier, extension } of imports) {
      const why = !stock ? "the stock image loader is not established by next.config"
        : declared.has(extension) ? "a project declaration may change the imported image shape"
        : size && size !== "2.4.0" ? "the project's image-size version may be incompatible with the Vite adapter"
        : !ownedAsset(app, file, specifier, paths, assets) ? "the request does not identify one local image in the selected app" : null;
      if (why) flagged.push({ file, line: literal.range().start.line + 1,
        why: `Static image ${specifier} left unchanged: ${why}. Check the actual loader and provide the URL and dimensions explicitly.` });
      else (sites[file] ??= []).push(literal.range().start.index);
    }
  }
  if (Object.keys(sites).length) flagged.push(...collisions);
  return { sites, flagged };
}

/** Apply only the exact literal nodes proved by the plan. Split action bodies
 * and the separately owned document writer must see the same edits. */
export function staticImageEdits(root: SgNode, file: string, sites: readonly number[] | undefined) {
  if (!sites?.length) return [];
  const offsets = new Set(sites);
  const tree = /\.[cm]?ts$/.test(file) ? parse({ text: files.read(file), path: file, language: "typescript" }).root() : root;
  return next().findStaticImageModules(tree).imports.flatMap(({ literal, specifier }) =>
    offsets.has(literal.range().start.index) ? [replace(literal, JSON.stringify(`${specifier}?next-static-image`))] : []);
}
