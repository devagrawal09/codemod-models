import { STAND_INS_DIR } from "./shared.ts";

/** Only the raster conventions whose asset routes were actually emitted. */
export interface ConventionIcon {
  file: string;
  url: string;
}

export const CONVENTION_ICON_MODULE = "convention-icon-sizes";
export const CONVENTION_ICON_BUILD = "convention-icon-sizes-build";

// Match the static image import planner's proof: the exact tested pin or a
// fresh pin, not a claim about ranges, aliases, catalogs or old named exports.
export const PROVEN_IMAGE_SIZE_VERSION = "2.4.0";

export function unprovedImageSizeDeclaration(manifestText: string): string | null {
  const sections = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"] as const;
  const manifest: Partial<Record<(typeof sections)[number], unknown>> = JSON.parse(manifestText);
  for (const section of sections) {
    const entries = manifest[section];
    if (!entries || typeof entries !== "object" || !Object.hasOwn(entries, "image-size")) continue;
    const version = (entries as Record<string, unknown>)["image-size"];
    if (version !== PROVEN_IMAGE_SIZE_VERSION)
      return `${section}["image-size"] is ${JSON.stringify(version)}, but the Vite reader is only proved with image-size ${PROVEN_IMAGE_SIZE_VERSION}`;
  }
  return null;
}

// A normal TS module gives tsc and other consumers the same type, with no
// dimensions unless Vite supplies the measured values. No asset or FS imports.
export const CONVENTION_ICON_FALLBACK = `// Replaced by the convention image plugin in Vite's module graph.
export const conventionIconSizes: Readonly<Partial<Record<string, { sizes: string }>>> = {};
`;

export const CONVENTION_ICON_PLUGIN = `import { Buffer } from "node:buffer";
import { closeSync, constants, fstatSync, openSync, readSync, realpathSync } from "node:fs";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";
import { imageSize } from "image-size";
import { normalizePath, type Plugin } from "vite";

// Keep reads bounded. This is dimension extraction, not a decoder or an optimizer.
const MAX_BYTES = 8 * 1024 * 1024;

function rasterBytes(path: string): Buffer {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = fstatSync(fd);
    if (!info.isFile() || info.size < 8 || info.size > MAX_BYTES) throw new Error("Not a bounded regular image file");
    const bytes = Buffer.alloc(info.size);
    for (let offset = 0; offset < bytes.length;) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, offset);
      if (!count) throw new Error("Truncated image");
      offset += count;
    }
    return bytes;
  } finally {
    closeSync(fd);
  }
}

function completeRaster(bytes: Buffer, type: string): boolean {
  if (type === "png") {
    let imageData = false;
    for (let pos = 8; pos + 12 <= bytes.length;) {
      const length = bytes.readUInt32BE(pos);
      const end = pos + 12 + length;
      if (end > bytes.length) return false;
      const tag = bytes.toString("ascii", pos + 4, pos + 8);
      if (tag === "IDAT" && length > 0) imageData = true;
      if (tag === "IEND") return imageData && length === 0;
      pos = end;
    }
    return false;
  }
  if (type === "jpg") return bytes.readUInt16BE(bytes.length - 2) === 0xffd9;
  if (type !== "ico") return false;
  const count = bytes.readUInt16LE(4);
  // The two Next bundlers can select different entries in a multi-image ICO.
  // Only measure an unambiguous single image.
  if (count !== 1 || bytes.length < 22) return false;
  const length = bytes.readUInt32LE(14);
  const start = bytes.readUInt32LE(18);
  return length > 0 && start >= 22 && start + length <= bytes.length;
}

export function conventionIconDimensions(appDir: string, icons: readonly { file: string; url: string }[]): Plugin {
  const root = realpathSync(appDir);
  const modulePath = "${STAND_INS_DIR}/${CONVENTION_ICON_MODULE}.ts";
  const moduleId = normalizePath(resolve(root, modulePath));
  const inputs = new Map(icons.map(icon => [normalizePath(resolve(root, icon.file)), icon]));
  return {
    name: "next-to-start:convention-icon-sizes",
    enforce: "pre",
    load(id) {
      if (id !== moduleId) return;
      const sizes = new Map<string, { sizes: string }>();
      for (const { file, url } of inputs.values()) {
        try {
          const path = resolve(root, file);
          const local = relative(root, path);
          const ext = extname(path).slice(1);
          const expected = ext === "jpeg" ? "jpg" : ext;
          if (!local || isAbsolute(local) || local === ".." || local.startsWith(".." + sep) ||
              !["png", "jpg", "ico"].includes(expected) || isAbsolute(file) || realpathSync(path) !== path) {
            throw new Error("Not a local raster convention");
          }
          this.addWatchFile(path);
          const bytes = rasterBytes(path);
          const { width, height, type } = imageSize(bytes);
          if (type !== expected || !completeRaster(bytes, type) ||
              !Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) {
            throw new Error("Unproved image dimensions");
          }
          sizes.set(url, { sizes: width + "x" + height });
        } catch {
          this.warn(file + ": the file is served with its MIME type but the head link lacks intrinsic sizes. Check the source image dimensions and set sizes in metadata if needed.");
        }
      }
      return "export const conventionIconSizes = " + JSON.stringify(Object.fromEntries(sizes)) + ";";
    },
    hotUpdate({ file, modules }) {
      if (!inputs.has(normalizePath(file))) return;
      const dimensions = this.environment.moduleGraph.getModuleById(moduleId);
      if (dimensions && !modules.includes(dimensions)) return [...modules, dimensions];
    },
  };
}
`;
