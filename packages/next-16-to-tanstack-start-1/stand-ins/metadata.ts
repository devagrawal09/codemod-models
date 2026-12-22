// Next.js-style metadata objects, rendered as TanStack Router head() entries.
// Written by the Next.js to TanStack Start codemod: route files pass each page's and layout's
// `metadata` / `generateMetadata()` result through metadataToHead().

type Url = string | URL;
type IconDescriptor = { url: Url; type?: string; sizes?: string; color?: string; rel?: string; media?: string; fetchPriority?: "high" | "low" | "auto" };
type Icon = Url | IconDescriptor;
type Image = Url | { url: Url; width?: number | string; height?: number | string; alt?: string; type?: string };
type Images = Image | Image[];
type Alternate = Url | null | undefined | { url: Url; title?: string }[];
type Robots = string | {
  index?: boolean;
  follow?: boolean;
  noarchive?: boolean;
  nosnippet?: boolean;
  noimageindex?: boolean;
  nocache?: boolean;
  googleBot?: string | Record<string, unknown>;
  [key: string]: unknown;
};

export interface Metadata {
  metadataBase?: URL | null;
  title?: string | null | { default?: string; template?: string; absolute?: string };
  description?: string | null;
  applicationName?: string | null;
  keywords?: string | string[] | null;
  authors?: { name?: string; url?: Url } | { name?: string; url?: Url }[] | null;
  creator?: string | null;
  publisher?: string | null;
  robots?: Robots | null;
  alternates?: {
    canonical?: Url | null;
    languages?: Record<string, Alternate>;
    media?: Record<string, Alternate>;
    types?: Record<string, Alternate>;
  } | null;
  icons?: Icon | Icon[] | { icon?: Icon | Icon[]; shortcut?: Icon | Icon[]; apple?: Icon | Icon[]; other?: IconDescriptor | IconDescriptor[] } | null;
  manifest?: Url | null;
  openGraph?: {
    title?: string;
    description?: string;
    url?: Url;
    siteName?: string;
    images?: Images;
    type?: string;
    locale?: string;
    [key: string]: unknown;
  } | null;
  twitter?: {
    card?: string;
    title?: string;
    description?: string;
    images?: Images;
    site?: string;
    creator?: string;
    [key: string]: unknown;
  } | null;
  verification?: Record<string, string | string[] | null | undefined> | null;
  other?: Record<string, string | number | (string | number)[]>;
  [key: string]: unknown;
}

export type ResolvingMetadata = Promise<Metadata>;

export interface Viewport {
  width?: string | number;
  height?: string | number;
  initialScale?: number;
  minimumScale?: number;
  maximumScale?: number;
  userScalable?: boolean;
  viewportFit?: "auto" | "contain" | "cover";
  interactiveWidget?: "resizes-visual" | "resizes-content" | "overlays-content";
  themeColor?: string | { media?: string; color: string } | { media?: string; color: string }[];
  colorScheme?: string;
}

export const DEFAULT_VIEWPORT = { name: "viewport", content: "width=device-width, initial-scale=1" };

import type * as MetadataRoute from "./metadata-route-types";
export type { MetadataRoute };
export type * as Instrumentation from "./instrumentation-types";

type Meta = Record<string, string>;
type Link = Record<string, string>;

function absolute(url: Url | undefined | null, base: URL | null | undefined): string | undefined {
  if (url === undefined || url === null) return undefined;
  if (url instanceof URL) return url.toString();
  if (!base || /^[a-z]+:/i.test(url) || url.startsWith("//")) return url;
  return new URL(url, base).toString();
}

/** alternates.languages, media and types as Next.js renders them: one <link rel="alternate"> per URL, in that order. */
function alternateLinks(alternates: Metadata["alternates"], base: URL | null | undefined): Link[] {
  const links: Link[] = [];
  const groups = [["hrefLang", alternates?.languages], ["media", alternates?.media], ["type", alternates?.types]] as const;
  for (const [attribute, group] of groups) {
    for (const [key, value] of Object.entries(group ?? {})) {
      const descriptors = Array.isArray(value) ? value : value === null || value === undefined ? [] : [{ url: value }];
      for (const descriptor of descriptors) {
        const href = absolute(descriptor.url, base);
        if (href === undefined) continue;
        const title: Link = "title" in descriptor && typeof descriptor.title === "string" ? { title: descriptor.title } : {};
        links.push({ rel: "alternate", [attribute]: key, href, ...title });
      }
    }
  }
  return links;
}

function list<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function iconLinks(icons: Metadata["icons"], base: URL | null | undefined): Link[] {
  if (!icons) return [];
  const link = (icon: Icon, rel: string): Link => {
    if (typeof icon === "string" || icon instanceof URL) return { rel, href: absolute(icon, base) ?? "" };
    const { url, rel: own, fetchPriority, ...rest } = icon;
    const attributes = Object.fromEntries(Object.entries(rest).filter((entry): entry is [string, string] => entry[1] !== undefined));
    return { rel: own ?? rel, href: absolute(url, base) ?? "", ...attributes, ...(fetchPriority ? { fetchpriority: fetchPriority } : {}) };
  };
  if (typeof icons === "string" || icons instanceof URL || Array.isArray(icons) || "url" in icons) return list(icons as Icon | Icon[]).map((icon) => link(icon, "icon"));
  return [
    ...list(icons.shortcut).map((icon) => link(icon, "shortcut icon")),
    ...list(icons.icon).map((icon) => link(icon, "icon")),
    ...list(icons.apple).map((icon) => link(icon, "apple-touch-icon")),
    ...list(icons.other).map((icon) => link(icon, "icon")),
  ];
}

function titleOf(title: Metadata["title"]): string | undefined {
  if (!title) return undefined;
  if (typeof title === "string") return title;
  return title.absolute ?? title.default;
}

function robotsContent(robots: Robots): string {
  if (typeof robots === "string") return robots;
  const parts: string[] = [];
  if (robots.index !== undefined) parts.push(robots.index ? "index" : "noindex");
  if (robots.follow !== undefined) parts.push(robots.follow ? "follow" : "nofollow");
  for (const key of ["noarchive", "nosnippet", "noimageindex", "nocache"] as const) {
    if (robots[key]) parts.push(key);
  }
  return parts.join(", ");
}

function images(prefix: "og" | "twitter", value: Images | undefined, base: URL | null | undefined): Meta[] {
  const key = prefix === "og" ? "property" : "name";
  const out: Meta[] = [];
  for (const image of list(value)) {
    const url = typeof image === "string" || image instanceof URL ? image : image.url;
    out.push({ [key]: `${prefix}:image`, content: absolute(url, base) ?? "" });
    if (typeof image === "object" && !(image instanceof URL)) {
      if (image.width) out.push({ [key]: `${prefix}:image:width`, content: String(image.width) });
      if (image.height) out.push({ [key]: `${prefix}:image:height`, content: String(image.height) });
      if (image.alt) out.push({ [key]: `${prefix}:image:alt`, content: image.alt });
    }
  }
  return out;
}

/** The routes the codemod wrote for a folder's opengraph-image, twitter-image, icon and apple-icon files. */
export interface FileImages {
  openGraph?: Images;
  twitter?: Images;
  icon?: Icon | Icon[];
  apple?: Icon | Icon[];
  favicon?: string;
}

/** Like Next.js, a folder's image files win over the images its metadata names. */
function withFileImages(metadata: Metadata | null | undefined, images: FileImages): Metadata {
  const out: Metadata = { ...metadata };
  if (images.openGraph) out.openGraph = { ...out.openGraph, images: images.openGraph };
  if (images.twitter) out.twitter = { card: "summary_large_image", ...out.twitter, images: images.twitter };
  if (images.icon || images.apple) {
    const icons = out.icons;
    const named = icons && typeof icons === "object" && !(icons instanceof URL) && !Array.isArray(icons) && !("url" in icons) ? icons : icons ? { icon: icons } : {};
    out.icons = { ...named, ...(images.icon ? { icon: images.icon } : {}), ...(images.apple ? { apple: images.apple } : {}) };
  }
  return out;
}

/**
 * A route's head as its loader computes it: the tags, and what the title template needs. `title` is
 * the route's own title when a parent's template applies to it (a string or `default`, not
 * `absolute`); `titleTemplate` is the template this route gives the routes below it.
 */
export interface RouteHead {
  meta: Meta[];
  links: Link[];
  title?: string;
  titleTemplate?: string;
}

/**
 * The heads a 404 carries. `notFoundHead` is the throwing layout's (its guard, in the layout's route file), and
 * after routeHead() the loaded layouts' below the match with it. `notFoundPageHead` is the page's own
 * (route-work.ts, guardWithPageHead): Next.js sends a 404's HTML with the layouts' metadata only and shows the
 * page's in the browser, so that one is for the browser.
 */
function notFoundData(error: unknown): { notFoundHead?: unknown; notFoundPageHead?: unknown; notFoundHeadMerged?: boolean } | undefined {
  if (typeof error !== "object" || error === null || !("isNotFound" in error) || error.isNotFound !== true) return undefined;
  const data = "data" in error ? error.data : undefined;
  return typeof data === "object" && data !== null ? data : undefined;
}

function asHead(head: unknown): RouteHead | undefined {
  if (typeof head !== "object" || head === null || !("meta" in head) || !("links" in head)) return undefined;
  if (!Array.isArray(head.meta) || !Array.isArray(head.links)) return undefined;
  return head as RouteHead;
}

/** The head a route's loader returned, alone or in a streamed route's result. */
function loadedHead(loaderData: unknown): RouteHead | undefined {
  const loader = loaderData as { head?: unknown; value?: { head?: unknown }; ok?: boolean } | undefined;
  return asHead(loader?.ok ? loader.value?.head : loader?.head);
}

/** `meta` with its title tag set to `title`. Empty is specified, not missing: Next's Metadata renderer omits an empty result. */
const withTitle = (meta: Meta[], title: string): Meta[] => {
  if (meta.some((tag) => "title" in tag)) return meta.flatMap((tag) => ("title" in tag ? (title ? [{ title }] : []) : [tag]));
  return title ? [...meta, { title }] : meta;
};

/**
 * `top` is a deeper segment's head: its tags replace the same tags of `base`, as Next.js merges
 * metadata, and `base`'s title template applies to its title. A title a template has been applied
 * to is final: it stays in `meta` with no `title` left for a template further up.
 */
function overlayHead(base: RouteHead, top: RouteHead): RouteHead {
  const key = (tag: Meta) => ("title" in tag ? "title" : tag["name"] ?? tag["property"] ?? tag["httpEquiv"] ?? JSON.stringify(tag));
  const replaced = new Set(top.meta.map(key));
  const topTitle = top.title !== undefined || top.meta.some((tag) => "title" in tag);
  const meta = [...base.meta.filter((tag) => !replaced.has(key(tag)) && !(topTitle && "title" in tag)), ...top.meta];
  const links = [...base.links, ...top.links];
  const titleTemplate = top.titleTemplate ?? base.titleTemplate;
  const template = titleTemplate === undefined ? {} : { titleTemplate };
  if (top.title !== undefined && base.titleTemplate)
    return { meta: withTitle(meta, base.titleTemplate.replace("%s", top.title)), links, ...template };
  const title = topTitle ? top.title : base.title;
  return { meta, links, ...(title === undefined ? {} : { title }), ...template };
}

/**
 * A layout guard's notFound() stops the page below it before its loader, and Next.js still shows
 * that page's metadata on the 404. Where the page's metadata is static (`export const metadata`),
 * its route carries a loader for it (`staticData.nextToStartHead`) and the guard's beforeLoad runs
 * through this: the page's head goes on the 404, over the throwing layout's. A page's
 * generateMetadata doesn't run behind a failed guard (Next.js runs it; README, "Behaves differently").
 */
export async function guardWithPageHead<T>(
  guard: Promise<T>,
  matches: readonly { staticData?: unknown; params?: unknown }[],
): Promise<T> {
  try {
    return await guard;
  } catch (error) {
    const page = matches.at(-1);
    const data: unknown = page?.staticData;
    const load = typeof data === "object" && data !== null && "nextToStartHead" in data ? data.nextToStartHead : undefined;
    if (typeof load === "function" && typeof error === "object" && error !== null && "isNotFound" in error && error.isNotFound === true) {
      try {
        const own = asHead(await (load as (input: { data: { params: unknown } }) => Promise<unknown>)({ data: { params: page?.params ?? {} } }));
        const before: unknown = "data" in error ? error.data : undefined;
        if (own) Object.assign(error, { data: { ...(typeof before === "object" && before !== null ? before : {}), notFoundPageHead: own } });
      } catch { /* The page's head failed to load: the 404 keeps the layout's. */ }
    }
    throw error;
  }
}

function showsPageHead(): boolean {
  return typeof document !== "undefined";
}

const swept = new WeakSet<object>();
const metaSelector = (tag: Meta) =>
  tag["name"] ? `meta[name="${CSS.escape(tag["name"])}"]` : tag["property"] ? `meta[property="${CSS.escape(tag["property"])}"]` : undefined;

/**
 * The document of a 404 arrives with the layouts' tags, and the browser's head has the page's. React doesn't
 * rewrite a <meta> whose content differs when it hydrates: it adds its own and leaves the server's, so the
 * document would have two descriptions with the server's first. Once React's tag is there, the server's goes.
 * Only for the tags the page sets, and only where the head has one tag of that name (not og:image and the like).
 */
function dropServerTags(page: Meta[], final: Meta[]): void {
  const wanted = new Map<string, string>();
  for (const tag of page) {
    const selector = metaSelector(tag);
    const content = tag["content"];
    if (!selector || content === undefined || final.filter((other) => metaSelector(other) === selector).length !== 1) continue;
    wanted.set(selector, content);
  }
  if (!wanted.size) return;
  const sweep = () => {
    for (const [selector, content] of wanted) {
      const tags = [...document.head.querySelectorAll(selector)];
      if (!tags.some((tag) => tag.getAttribute("content") === content)) continue;
      for (const tag of tags) if (tag.getAttribute("content") !== content) tag.remove();
    }
  };
  const observer = new MutationObserver(sweep);
  observer.observe(document.head, { childList: true });
  sweep();
  // Hydration is long done by then; a later navigation's tags are React's own to change.
  setTimeout(() => observer.disconnect(), 10_000);
}

/**
 * A route's `head` option: its head with the nearest parent's title template applied, as Next.js
 * does (`title: { template: "%s | Site" }` in a layout, `title: "About"` in a page below it).
 */
export function routeHead(
  head: RouteHead | undefined,
  { matches, match }: {
    matches: readonly { id: string; loaderData?: unknown }[];
    match: { id: string; error?: unknown };
  },
): { meta: Meta[]; links: Link[] } {
  const index = matches.findIndex((m) => m.id === match.id);
  // A notFound() shows at this match, the nearest not-found above what threw it: a layout's guard
  // or a page's loader. Next.js shows that 404 with the metadata of every segment down to the page,
  // so the heads of the layouts that did load below this match apply, then the one the 404 carries.
  // The router asks no route below this one for its head.
  const data = notFoundData(match.error);
  if (data) {
    if (!data.notFoundHeadMerged) {
      const below = index < 0 ? [] : matches.slice(index + 1).flatMap((m) => loadedHead(m.loaderData) ?? []);
      const layouts = [...below, asHead(data.notFoundHead)].flatMap((part) => part ?? []);
      // The browser gets this match's error with the document, not what the matches below it
      // loaded: keep the merged head on the error for the head it computes when it hydrates.
      if (layouts.length) data.notFoundHead = layouts.reduce(overlayHead);
      data.notFoundHeadMerged = true;
    }
    // The page's own head is for the browser: the HTML of a 404 has the layouts' on Next.js, for every agent.
    const own = showsPageHead() ? asHead(data.notFoundPageHead) : undefined;
    for (const part of [asHead(data.notFoundHead), own])
      if (part) head = head ? overlayHead(head, part) : part;
    if (own && head && !swept.has(data)) {
      swept.add(data);
      dropServerTags(own.meta, head.meta);
    }
  }
  if (!head) return { meta: [], links: [] };
  const { meta, links, title } = head;
  if (title === undefined) return { meta, links };
  for (let i = (index < 0 ? matches.length : index) - 1; i >= 0; i--) {
    const template = loadedHead(matches[i]?.loaderData)?.titleTemplate;
    if (template) return { meta: withTitle(meta, template.replace("%s", title)), links };
  }
  return { meta, links };
}

export function metadataToHead(metadata?: Metadata | null, viewport?: Viewport | null, fileImages?: FileImages): RouteHead {
  const meta: Meta[] = [];
  const links: Link[] = [];
  if (fileImages?.favicon) links.push({ rel: "icon", href: fileImages.favicon, type: "image/x-icon" });
  if (fileImages) metadata = withFileImages(metadata, fileImages);
  if (metadata) {
    const base = metadata.metadataBase;
    const title = titleOf(metadata.title);
    if (title) meta.push({ title });
    if (metadata.description) meta.push({ name: "description", content: metadata.description });
    if (metadata.applicationName) meta.push({ name: "application-name", content: metadata.applicationName });
    if (metadata.keywords) meta.push({ name: "keywords", content: list(metadata.keywords).join(", ") });
    for (const author of list(metadata.authors)) if (author.name) meta.push({ name: "author", content: author.name });
    if (metadata.creator) meta.push({ name: "creator", content: metadata.creator });
    if (metadata.publisher) meta.push({ name: "publisher", content: metadata.publisher });
    if (metadata.robots) meta.push({ name: "robots", content: robotsContent(metadata.robots) });
    const canonical = absolute(metadata.alternates?.canonical, base);
    if (canonical) links.push({ rel: "canonical", href: canonical });
    links.push(...alternateLinks(metadata.alternates, base));
    links.push(...iconLinks(metadata.icons, base));
    const manifest = absolute(metadata.manifest, base);
    if (manifest) links.push({ rel: "manifest", href: manifest });
    const og = metadata.openGraph;
    if (og) {
      const fields: [string, string | undefined][] = [
        ["og:title", og.title ?? title],
        ["og:description", og.description ?? metadata.description ?? undefined],
        ["og:url", absolute(og.url, base)],
        ["og:site_name", og.siteName],
        ["og:locale", og.locale],
        ["og:type", og.type ?? "website"],
      ];
      for (const [property, content] of fields) if (content) meta.push({ property, content });
      meta.push(...images("og", og.images, base));
    }
    const twitter = metadata.twitter;
    if (twitter) {
      const fields: [string, string | undefined][] = [
        ["twitter:card", twitter.card ?? "summary"],
        ["twitter:title", twitter.title ?? og?.title ?? title],
        ["twitter:description", twitter.description ?? og?.description ?? metadata.description ?? undefined],
        ["twitter:site", twitter.site],
        ["twitter:creator", twitter.creator],
      ];
      for (const [name, content] of fields) if (content) meta.push({ name, content });
      meta.push(...images("twitter", twitter.images, base));
    }
    for (const [name, value] of Object.entries(metadata.verification ?? {})) {
      for (const content of list(value)) meta.push({ name: name === "google" ? "google-site-verification" : name, content });
    }
    for (const [name, value] of Object.entries(metadata.other ?? {})) {
      for (const content of list(value)) meta.push({ name, content: String(content) });
    }
  }
  if (viewport) {
    const dimensions = [
      ["width", viewport.width ?? "device-width"],
      ["height", viewport.height],
      ["initial-scale", viewport.initialScale ?? 1],
      ["minimum-scale", viewport.minimumScale],
      ["maximum-scale", viewport.maximumScale],
      ["user-scalable", viewport.userScalable === undefined ? undefined : viewport.userScalable ? "yes" : "no"],
      ["viewport-fit", viewport.viewportFit],
      ["interactive-widget", viewport.interactiveWidget],
    ].flatMap(([key, value]) => value === undefined ? [] : [`${key}=${value}`]);
    if (dimensions.length) meta.push({ name: "viewport", content: dimensions.join(", ") });
    for (const color of list(viewport.themeColor)) {
      if (typeof color === "string") meta.push({ name: "theme-color", content: color });
      else meta.push({ name: "theme-color", content: color.color, ...(color.media ? { media: color.media } : {}) });
    }
    if (viewport.colorScheme) meta.push({ name: "color-scheme", content: viewport.colorScheme });
  }
  const head: RouteHead = { meta, links };
  const own = metadata?.title;
  if (typeof own === "string") head.title = own;
  else if (own && own.absolute === undefined && own.default !== undefined) head.title = own.default;
  if (own && typeof own === "object" && own.template) head.titleTemplate = own.template;
  return head;
}

export function robotsToText(robots: MetadataRoute.Robots): string {
  const lines: string[] = [];
  for (const rule of list(robots.rules)) {
    for (const agent of list(rule.userAgent ?? "*")) lines.push(`User-Agent: ${agent}`);
    for (const allow of list(rule.allow)) lines.push(`Allow: ${allow}`);
    for (const disallow of list(rule.disallow)) lines.push(`Disallow: ${disallow}`);
    if (rule.crawlDelay !== undefined) lines.push(`Crawl-delay: ${rule.crawlDelay}`);
    lines.push("");
  }
  if (robots.host) lines.push(`Host: ${robots.host}`);
  for (const sitemap of list(robots.sitemap)) lines.push(`Sitemap: ${sitemap}`);
  return lines.join("\n") + "\n";
}

const xmlEscape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

export function sitemapToXml(entries: MetadataRoute.Sitemap): string {
  const urls = entries.map((entry) => {
    const lines = [`<loc>${xmlEscape(entry.url)}</loc>`];
    if (entry.lastModified) lines.push(`<lastmod>${entry.lastModified instanceof Date ? entry.lastModified.toISOString() : entry.lastModified}</lastmod>`);
    if (entry.changeFrequency) lines.push(`<changefreq>${entry.changeFrequency}</changefreq>`);
    if (entry.priority !== undefined) lines.push(`<priority>${entry.priority}</priority>`);
    return `<url>\n${lines.join("\n")}\n</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}
