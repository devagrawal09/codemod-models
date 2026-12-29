// next/font/google's self-hosting. As Next.js does, the build downloads each font's stylesheet and files
// from Google Fonts, serves them as its own assets under /_next/static/media/, and the visitor's browser
// asks Google for nothing. The stylesheet goes into src/start/next/fonts.css. A failed download fails
// `vite build`; `vite dev` warns and shows the fallback font. Downloads are kept in node_modules/.cache.
// Under Vitest nothing is downloaded.
// Written by the Next.js to TanStack Start codemod; vite.config uses it.
import { createHash } from "node:crypto";
import { Buffer } from "node:buffer";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

export interface GoogleFont {
  family: string;
  /** The css2 URL next/font/google asks for. */
  url: string;
  /** The subsets whose files the root layout preloads. */
  preload?: string[];
}

export interface GoogleFontsOptions {
  fetch?: typeof fetch;
  /** Tries after the first, as Next.js's three. */
  retries?: number;
}

const MEDIA = "_next/static/media/";
// Google serves woff2, split by unicode-range, to a current browser.
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const MIME: Record<string, string> = {
  woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", otf: "font/otf", eot: "application/vnd.ms-fontobject",
};
const FONT_SOURCE = /\bsrc:\s*url\(\s*(?:"([^"]+)"|'([^']+)'|([^)'"\s]+))\s*\)\s*(?:format\([^)]*\))?\s*;/gi;

function googleUrl(url: string, kind: "sheet" | "font"): URL {
  const parsed = new URL(url);
  const host = kind === "sheet" ? "fonts.googleapis.com" : "fonts.gstatic.com";
  if (parsed.protocol !== "https:" || parsed.host !== host || parsed.username || parsed.password ||
      (kind === "sheet" ? parsed.pathname !== "/css2" : !/^\/s\/[\w./-]+\.(?:woff2?|ttf|otf|eot)$/.test(parsed.pathname)))
    throw new Error(`not a Google Fonts URL: ${url}`);
  return parsed;
}

export function googleFonts(fonts: GoogleFont[], options: GoogleFontsOptions = {}): Plugin {
  const request = options.fetch ?? fetch;
  const retries = options.retries ?? 3;
  let base = "/";
  let cacheDir = "";
  let serve = false;
  let logger: { warn(message: string): void } | undefined;
  let loading: Promise<{ css: string; files: Map<string, Buffer>; preloads: string[] }> | undefined;
  const pending = new Map<string, Promise<Buffer>>();

  async function download(url: string): Promise<Buffer> {
    const cached = join(cacheDir, createHash("sha256").update(url).digest("hex"));
    try {
      return readFileSync(cached);
    } catch {
      // Not downloaded yet.
    }
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await request(url, {
          headers: { "user-agent": USER_AGENT },
          redirect: "error",
          signal: AbortSignal.timeout(serve ? 3000 : 30000),
        });
        if (response.status !== 200) throw new Error(`${url} answered ${response.status}`);
        const body = Buffer.from(await response.arrayBuffer());
        mkdirSync(cacheDir, { recursive: true });
        // Renamed into place, so another build never reads half a file.
        writeFileSync(`${cached}.${process.pid}`, body);
        renameSync(`${cached}.${process.pid}`, cached);
        return body;
      } catch (error) {
        if (attempt >= retries) throw error;
        await new Promise((resolve) => setTimeout(resolve, 100 * 2 ** attempt));
      }
    }
  }

  function fetchOnce(url: string): Promise<Buffer> {
    const existing = pending.get(url);
    if (existing) return existing;
    const result = download(url);
    pending.set(url, result);
    return result;
  }

  async function load() {
    const files = new Map<string, Buffer>();
    const preloads = new Set<string>();
    const sheets = await Promise.all(
      fonts.map(async ({ family, url, preload }) => {
        try {
          googleUrl(url, "sheet");
          let [css = ""] = (await fetchOnce(url)).toString("utf8").split("body {", 1);
          // Do not emit an unexpected @import, selector or font source to browsers.
          // Google describes each subset in a comment before its @font-face.
          const face = /(?:\/\*\s*([\w-]+)\s*\*\/\s*)?@font-face\s*\{([^{}]+)\}/g;
          const found = new Map<string, boolean>();
          if (css.replaceAll(face, "").replaceAll(/\/\*[^]*?\*\//g, "").trim())
            throw new Error(`${url} contains unsupported Google Fonts CSS`);
          for (const [, subset = "", rule = ""] of css.matchAll(face)) {
            const sources = [...rule.matchAll(FONT_SOURCE)];
            const [sourceMatch] = sources;
            if (!sourceMatch || sources.length !== 1 || /url\s*\(|@|\\|\/\*/i.test(rule.replaceAll(FONT_SOURCE, "")))
              throw new Error(`${url} contains an unsupported font source`);
            const [, plainDouble, plainSingle, unquoted] = sourceMatch;
            const source = plainDouble ?? plainSingle ?? unquoted;
            if (!source) throw new Error(`${url} contains an empty font source`);
            googleUrl(source, "font");
            found.set(source, found.get(source) || (preload?.includes(subset) ?? false));
          }
          if (!found.size) throw new Error(`${url} has no font files`);
          const replacements = new Map<string, string>();
          await Promise.all(
            [...found].map(async ([source, preloaded]) => {
              const body = await fetchOnce(source);
              const extension = new URL(source).pathname.split(".").at(-1);
              if (!extension) throw new Error(`${source} has no font extension`);
              const name = `${createHash("sha256").update(body).digest("hex").slice(0, 16)}.${extension}`;
              files.set(name, body);
              replacements.set(source, `url(${base}${MEDIA}${name})`);
              if (preloaded) preloads.add(name);
            }),
          );
          css = css.replaceAll(FONT_SOURCE, (declaration: string, double?: string, single?: string, bare?: string) =>
            declaration.replace(/url\([^)]*\)/i, replacements.get(double ?? single ?? bare ?? "") ?? ""));
          return css;
        } catch (error) {
          const cause = error instanceof Error ? error.message : String(error);
          const message = `next/font: Failed to fetch \`${family}\` from Google Fonts: ${cause}. Check the network connection; behind a proxy, set NODE_USE_ENV_PROXY=1 with HTTPS_PROXY.`;
          if (!serve) throw new Error(message, { cause: error });
          logger?.warn(`${message} Using the fallback font.`);
          return "";
        }
      }),
    );
    return { css: sheets.join(""), files, preloads: [...preloads].sort() };
  }

  const loaded = () => (loading ??= load());

  const plugin: Plugin & { nitro: { setup(nitro: { options: { routeRules: Record<string, object> } }): void } } = {
    name: "next-to-start:google-fonts",
    enforce: "pre",
    sharedDuringBuild: true,
    // The built server caches them as next start does: their names change with their bytes.
    nitro: {
      setup(nitro) {
        nitro.options.routeRules[`/${MEDIA}**`] ??= { headers: { "cache-control": "public, max-age=31536000, immutable" } };
      },
    },
    configResolved(config) {
      base = config.base.endsWith("/") ? config.base : `${config.base}/`;
      serve = config.command === "serve";
      cacheDir = join(config.root, "node_modules/.cache/next-to-start-google-fonts");
      ({ logger } = config);
    },
    async transform(code, id) {
      // A test run that loads vite.config downloads nothing: it needs no fonts.
      if ("VITEST" in process.env) return null;
      const [file = ""] = id.split("?", 1);
      // `fonts.css?url` is a JavaScript module; Vite compiles the stylesheet under another query.
      if (file.endsWith("/src/start/next/fonts.css") && !/[?&]url\b/.test(id)) return { code: `${(await loaded()).css}${code}`, map: null };
      if (file.endsWith("/src/start/google-font-preloads.ts")) {
        const links = (await loaded()).preloads.map((name) => ({
          rel: "preload",
          href: `${base}${MEDIA}${name}`,
          as: "font",
          type: MIME[name.slice(name.lastIndexOf(".") + 1)] ?? "application/octet-stream",
          crossOrigin: "anonymous" as const,
        }));
        return { code: `export const googleFontPreloads = ${JSON.stringify(links)};\n`, map: null };
      }
      return null;
    },
    async generateBundle() {
      if (this.environment.config.consumer !== "client") return;
      for (const [name, source] of (await loaded()).files) this.emitFile({ type: "asset", fileName: `${MEDIA}${name}`, source });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split("?", 1)[0] ?? "";
        if (!path.startsWith(`${base}${MEDIA}`)) return next();
        const name = path.slice(base.length + MEDIA.length);
        const send = async (): Promise<void> => {
          try {
            const body = (await loaded()).files.get(name);
            if (!body) {
              next();
              return;
            }
            res.setHeader("content-type", MIME[name.slice(name.lastIndexOf(".") + 1)] ?? "application/octet-stream");
            res.setHeader("cache-control", "public, max-age=31536000, immutable");
            res.end(body);
          } catch (error) {
            next(error);
          }
        };
        void send();
      });
    },
  };
  return plugin;
}
