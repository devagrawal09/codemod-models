// Next.js-style metadata objects, rendered as TanStack Router head() entries.
// Written by the Next.js to TanStack Start codemod: route files pass each page's and layout's
// `metadata` / `generateMetadata()` result through metadataToHead().

import { alternateUrl, applyTitleTemplate, formatDetectionContent, inheritedSocialImageUrl, openGraphUrl, resolveAppleWebApp, resolveSocialDefaults, resolveTwitterCard, robotsContent, selectIcons, specifiedFields, type HeadField, type AppleWebApp, type FormatDetection, type Referrer, type Robots, type SocialFields, type TwitterFields } from "@codemod-models/next-16/metadata-fields";

export type { FileSizeSuffix, ResponseLimit, SizeLimit } from "./size-limits";

declare const NEXT_TO_START_METADATA_TRAILING_SLASH: boolean;
declare const NEXT_TO_START_METADATA_BASE_PATH: string;
const slash = typeof NEXT_TO_START_METADATA_TRAILING_SLASH !== "undefined" && NEXT_TO_START_METADATA_TRAILING_SLASH;

type Url = string | URL;
type IconDescriptor = { url: Url; type?: string; sizes?: string; color?: string; rel?: string; media?: string; fetchPriority?: "high" | "low" | "auto" };
type Icon = Url | IconDescriptor;
type Image = Url | { url: Url; width?: number | string; height?: number | string; alt?: string; type?: string };
type Images = Image | Image[];
type Alternate = Url | null | undefined | { url: Url; title?: string }[];
export interface Metadata {
  metadataBase?: URL | null;
  title?: string | null | { default?: string; template?: string; absolute?: string };
  description?: string | null;
  applicationName?: string | null;
  appleWebApp?: AppleWebApp | null | undefined;
  keywords?: string | string[] | null;
  authors?: { name?: string; url?: Url } | { name?: string; url?: Url }[] | null;
  creator?: string | null;
  publisher?: string | null;
  referrer?: Referrer | null | undefined;
  formatDetection?: FormatDetection | null | undefined;
  robots?: Robots | null | undefined;
  alternates?: {
    canonical?: Url | { url: Url } | null;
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

/** Next applies the file convention after the root layout's metadata, before descendants. */
export function fileManifest(metadata: Metadata | null | undefined, path: string,
  basePath = typeof NEXT_TO_START_METADATA_BASE_PATH === "string" ? NEXT_TO_START_METADATA_BASE_PATH : ""): Metadata {
  return { ...metadata, manifest: basePath + path };
}

export interface Viewport {
  width?: string | number;
  height?: string | number;
  initialScale?: number;
  minimumScale?: number;
  maximumScale?: number;
  userScalable?: boolean;
  viewportFit?: "auto" | "contain" | "cover";
  interactiveWidget?: "resizes-visual" | "resizes-content" | "overlays-content";
  themeColor?: string | ThemeColor | ThemeColor[] | null;
  colorScheme?: string;
}

export const DEFAULT_VIEWPORT = { name: "viewport", content: "width=device-width, initial-scale=1" };

import type * as MetadataRoute from "./metadata-route-types";
export type { MetadataRoute };
export type * as Instrumentation from "./instrumentation-types";

type Meta = Record<string, string>;
type ThemeColor = { media?: string; color: string };
type Link = Record<string, string>;

function absolute(url: Url | undefined | null, base: URL | null | undefined): string | undefined {
  if (url === undefined || url === null) return undefined;
  if (url instanceof URL) return url.toString();
  if (!base || /^[a-z]+:/i.test(url) || url.startsWith("//")) return url;
  return new URL(url, base).toString();
}

/** alternates.languages, media and types as Next.js renders them: one <link rel="alternate"> per URL, in that order. */
function alternateLinks(alternates: Metadata["alternates"], resolve: (url: Url) => string): Link[] {
  const links: Link[] = [];
  const groups = [["hrefLang", alternates?.languages], ["media", alternates?.media], ["type", alternates?.types]] as const;
  for (const [attribute, group] of groups) {
    for (const [key, value] of Object.entries(group ?? {})) {
      const descriptors = Array.isArray(value) ? value : value === null || value === undefined ? [] : [{ url: value }];
      for (const descriptor of descriptors) {
        const href = resolve(descriptor.url);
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

function iconLinks(icons: Metadata["icons"]): Link[] {
  if (!icons) return [];
  const link = (icon: Icon, rel: string): Link => {
    if (typeof icon === "string" || icon instanceof URL) return { rel, href: String(icon) };
    const { url, rel: own, fetchPriority, ...rest } = icon;
    const attributes = Object.fromEntries(Object.entries(rest).filter((entry): entry is [string, string] => entry[1] !== undefined));
    return { rel: own ?? rel, href: String(url), ...attributes, ...(fetchPriority ? { fetchpriority: fetchPriority } : {}) };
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
  return title.absolute || title.default;
}

type SocialImageTag = [suffix: string, content: string];

function socialImages(value: Images | undefined, base: URL | null | undefined): SocialImageTag[] | undefined {
  if (value == null) return undefined;
  const out: SocialImageTag[] = [];
  for (const image of list(value)) {
    if (!image) continue;
    const url = typeof image === "string" || image instanceof URL ? image : image.url;
    if (!url) continue;
    out.push(["image", absolute(url, base) ?? ""]);
    if (typeof image === "object" && !(image instanceof URL)) {
      if (image.width) out.push(["image:width", String(image.width)]);
      if (image.height) out.push(["image:height", String(image.height)]);
      if (image.alt) out.push(["image:alt", image.alt]);
    }
  }
  return out;
}

type OpenGraphSocial = SocialFields<SocialImageTag> & { siteName?: string | undefined; locale?: string | undefined; type?: string | undefined };
type TwitterSocial = TwitterFields<SocialImageTag> & { site?: string | undefined; creator?: string | undefined };

/** Keep the authored social fields distinct from the provisional per-segment
 * tags. Missing inherits, null replaces, and {} enables default tags. */
type SocialSegment = {
  description?: string | null | undefined;
  openGraph?: OpenGraphSocial | null | undefined;
  twitter?: TwitterSocial | null | undefined;
  openGraphFile?: SocialImageTag[] | undefined;
  twitterFile?: SocialImageTag[] | undefined;
  range: [number, number];
};

function socialSegment(metadata: Metadata, files: FileImages | undefined, start: number): SocialSegment {
  const { description, openGraph: og, twitter } = metadata;
  return {
    description: Object.hasOwn(metadata, "description") ? description ?? null : undefined,
    openGraph: og ? {
      title: og.title, description: og.description, images: socialImages(og.images, metadata.metadataBase),
      siteName: og.siteName, locale: og.locale, type: og.type,
    } : Object.hasOwn(metadata, "openGraph") ? null : undefined,
    twitter: twitter ? {
      title: twitter.title, description: twitter.description, images: socialImages(twitter.images, metadata.metadataBase),
      card: twitter.card, site: twitter.site, creator: twitter.creator,
    } : Object.hasOwn(metadata, "twitter") ? null : undefined,
    openGraphFile: og && Object.hasOwn(og, "images") ? undefined : socialImages(files?.openGraph, metadata.metadataBase),
    twitterFile: twitter && Object.hasOwn(twitter, "images") ? undefined : socialImages(files?.twitter, metadata.metadataBase),
    range: [start, start],
  };
}

type SocialOwner<Fields> = { owner: number; imageOwner: number; fields: Fields };
type SocialFamilies = {
  description?: string | null | undefined;
  openGraph?: SocialOwner<OpenGraphSocial> | undefined;
  twitter?: SocialOwner<TwitterSocial> | undefined;
};

/** Authored keys replace whole families. A file at that or a later segment
 * only overlays images, retaining already-resolved fields (including card). */
function mergeSocialSegment(families: SocialFamilies, segment: SocialSegment, i: number): void {
  if (segment.description !== undefined) families.description = segment.description;
  if (segment.openGraph !== undefined) families.openGraph = segment.openGraph
    ? { owner: i, imageOwner: i, fields: segment.openGraph } : undefined;
  if (segment.twitter !== undefined) families.twitter = segment.twitter
    ? { owner: i, imageOwner: i, fields: segment.twitter } : undefined;
  if (segment.openGraphFile) {
    const previous = families.openGraph;
    families.openGraph = {
      owner: previous?.owner ?? i, imageOwner: i,
      fields: { ...previous?.fields, images: segment.openGraphFile },
    };
  }
  if (segment.twitterFile) {
    const previous = families.twitter;
    families.twitter = {
      owner: previous?.owner ?? i, imageOwner: i,
      fields: {
        ...previous?.fields, images: segment.twitterFile,
        card: resolveTwitterCard(previous?.fields ?? { images: segment.twitterFile }),
      },
    };
  }
}

function socialTags(
  families: SocialFamilies,
  { openGraph: og, twitter }: ReturnType<typeof resolveSocialDefaults<SocialImageTag>>,
  url?: string,
): Meta[] {
  const tags: Meta[] = [];
  if (og) {
    const fields = families.openGraph?.fields;
    for (const [suffix, content] of [
      ["title", og.title], ["description", og.description], ["url", url],
      ["site_name", fields?.siteName], ["locale", fields?.locale], ["type", fields?.type],
      ...(og.images ?? []),
    ]) if (content) tags.push({ property: `og:${suffix}`, content });
  }
  if (twitter) {
    const fields = families.twitter?.fields;
    for (const [suffix, content] of [
      ["card", twitter.card], ["title", twitter.title], ["description", twitter.description],
      ["site", fields?.site], ["creator", fields?.creator], ...(twitter.images ?? []),
    ]) if (content) tags.push({ name: `twitter:${suffix}`, content });
  }
  return tags;
}

/** The routes the codemod wrote for a folder's opengraph-image, twitter-image, icon and apple-icon files. */
export interface FileImages {
  openGraph?: Images;
  twitter?: Images;
  icon?: Icon | Icon[];
  apple?: Icon | Icon[];
  favicon?: string | { url: string; sizes?: string };
}

/** Icon conventions are selected separately from social files and favicon. */
function withFileImages(metadata: Metadata | null | undefined, images: FileImages): Metadata {
  const out: Metadata = { ...metadata };
  if (images.icon || images.apple) {
    out.icons = selectIcons<NonNullable<Metadata["icons"]>>(out.icons, {
      ...(images.icon ? { icon: images.icon } : {}), ...(images.apple ? { apple: images.apple } : {}),
    });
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
  themeColors?: ThemeColor[];
  links: Link[];
  title?: string;
  titleTemplate?: string;
  fields?: HeadField[];
  /** Structured tags precede social, verification, other and viewport tags. */
  structuredEnd?: number;
  verificationRange?: [number, number];
  otherTags?: { range: [number, number]; keys: string[] };
  /** Ranges distinguish generated links from unrelated rel values and favicon. */
  iconRange?: [number, number];
  conventionIcons?: Link[];
  authoredIcons?: boolean;
  manifestIndex?: number;
  metadataBase?: string | null;
  sameSegmentLayout?: boolean;
  clearsTitle?: boolean;
  alternateInputs?: { first: number; values: { input: string; isUrl: boolean }[] };
  socialUrl?: { input: string; isUrl: boolean };
  social?: SocialSegment;
}

/**
 * The heads a 404 carries. `notFoundHead` is the throwing layout's (its guard, in the layout's route file), and
 * after routeHead() the loaded layouts' below the match with it. `notFoundPageHead` is the page's own
 * (route-work.ts, guardWithPageHead): Next.js sends a 404's HTML with the layouts' metadata only and shows the
 * page's in the browser, so that one is for the browser.
 */
function notFoundData(error: unknown): { notFoundHead?: unknown; notFoundPageHead?: unknown; notFoundLayouts?: RouteHead[]; nextToStartUnmatched?: boolean } | undefined {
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

/** HeadContent deduplicates by name, not media. Render the nearest declared
 * list in the document instead, including an empty list that clears a parent. */
export function documentThemeColors(matches: readonly {
  loaderData?: unknown; error?: unknown; status?: string; _notFound?: boolean; _assetEnd?: number;
}[], hydrated = false): ThemeColor[] {
  // Match Router's HeadContent presentation boundary, not a cached descendant
  // beyond a pending or failed match. Hydration can supply its own cutoff.
  let end = matches.length;
  // A guard can prevent the page loader from running. Its boundary receives
  // the layout head with the error, and the page's own head after hydration.
  for (let index = 0; index < end; index++) {
    const match = matches[index];
    if (!match) continue;
    if (match._assetEnd !== undefined) end = Math.min(end, Math.max(index + 1, match._assetEnd));
    else if (match._notFound || (match.status && match.status !== "success")) end = index + 1;
    const data = notFoundData(match.error);
    if (!data || data.nextToStartUnmatched) continue;
    const page = hydrated ? asHead(data.notFoundPageHead) : undefined;
    const colors = page?.themeColors ?? asHead(data.notFoundHead)?.themeColors ??
      data.notFoundLayouts?.slice().reverse().find(layout => layout.themeColors)?.themeColors;
    if (colors) return colors;
  }
  for (let index = end - 1; index >= 0; index--) {
    const colors = loadedHead(matches[index]?.loaderData)?.themeColors;
    if (colors) return colors;
  }
  return [];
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
  const themeColors = top.themeColors ?? base.themeColors;
  const template = { ...(titleTemplate === undefined ? {} : { titleTemplate }), ...(themeColors ? { themeColors } : {}) };
  if (top.title !== undefined && base.titleTemplate)
    return { meta: withTitle(meta, applyTitleTemplate(base.titleTemplate, top.title)), links, ...template };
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

/** Don't let a more specific route's robots policy shadow the 404's noindex.
 * Keep its other directives (e.g. nosnippet), not a conflicting index/all. */
function noindexTags(meta: Meta[]): Meta[] {
  return meta.map(tag => {
    if (tag["name"]?.toLowerCase() !== "robots") return tag;
    const directives = (tag["content"] ?? "").split(",").map(value => value.trim()).filter(Boolean);
    const kept = directives.map(value => /^none$/i.test(value) ? "nofollow" : value)
      .filter(value => !/^(all|index|noindex)$/i.test(value));
    return { ...tag, content: ["noindex", ...new Set(kept)].join(", ") };
  });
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

/** Titles in loader data are untemplated. Compose them only when the full
 * match list is known, so an ancestor can also supply a social default. */
function resolvedTitle(others: readonly (RouteHead | undefined)[], index: number): string | undefined {
  for (let i = index; i >= 0; i--) {
    const head = others[i];
    if (!head) continue;
    if (head.clearsTitle) return undefined;
    if (head.title !== undefined) {
      const before = head.sameSegmentLayout ? Math.max(0, i - 1) : i;
      const parent = others.slice(0, before).reverse().find(item => item?.titleTemplate || item?.clearsTitle ||
        item?.title !== undefined || item?.meta.some(tag => "title" in tag));
      return applyTitleTemplate(parent?.titleTemplate, head.title) || undefined;
    }
    const absolute = head.meta.find(tag => "title" in tag)?.["title"];
    if (absolute !== undefined) return absolute;
  }
  return undefined;
}

function resolveInheritedImages<T extends SocialFields<SocialImageTag>>(
  family: SocialOwner<T> | undefined, others: readonly (RouteHead | undefined)[],
): T | undefined {
  if (!family) return undefined;
  const { fields, imageOwner } = family;
  if (!fields.images?.length || others[imageOwner]?.metadataBase !== undefined) return fields;
  let base: string | null | undefined;
  for (let i = imageOwner - 1; i >= 0; i--) {
    base = others[i]?.metadataBase;
    if (base !== undefined) break;
  }
  if (!base) return fields;
  return { ...fields, images: fields.images.map<SocialImageTag>(([suffix, content]) =>
    [suffix, suffix === "image" ? inheritedSocialImageUrl(content, base, URL) : content]) };
}

/** Each social family comes from its most specific owner, but its defaults
 * depend on the whole route. Replace only our generated social tag range. */
function projectSocialTags(head: RouteHead, others: readonly (RouteHead | undefined)[], index: number): Meta[] {
  const social = head.social;
  if (!social) return head.meta;
  const families: SocialFamilies = {};
  others.forEach((other, i) => {
    if (other?.social) mergeSocialSegment(families, other.social, i);
  });
  const [from, to] = social.range;
  const shouldRenderOg = index === families.openGraph?.owner;
  const shouldRenderTwitter = index === (families.twitter?.owner ?? families.openGraph?.owner);
  let tags: Meta[] = [];
  if (shouldRenderOg || shouldRenderTwitter) {
    const resolved = resolveSocialDefaults({
      title: resolvedTitle(others, others.length - 1),
      description: families.description,
    }, resolveInheritedImages(families.openGraph, others), resolveInheritedImages(families.twitter, others));
    const url = head.meta.slice(from, to).find(tag => tag["property"] === "og:url")?.["content"];
    tags = socialTags(families, {
      openGraph: shouldRenderOg ? resolved.openGraph : undefined,
      twitter: shouldRenderTwitter ? resolved.twitter : undefined,
    }, url);
  }
  return [...head.meta.slice(0, from), ...tags, ...head.meta.slice(to)];
}

/** Router deduplicates named tags, but can't tell that e.g. robots as a
 * string clears an inherited Googlebot directive. Project each match against
 * the already-loaded descendants. Never mutate cached layout loader data. */
function inheritedHead(head: RouteHead, matches: readonly { loaderData?: unknown; pathname?: string }[], index: number) {
  if (index < 0) return head;
  const others = matches.map(match => loadedHead(match.loaderData));
  others[index] = head;
  const below = others.slice(index + 1);
  const replaced = new Set(below.flatMap(child => child?.fields ?? []));
  const hidden = new Set<string>();
  for (const key of ["description", "creator", "publisher", "keywords"] as const)
    if (replaced.has(key)) hidden.add(key);
  if (replaced.has("applicationName")) hidden.add("application-name");
  if (replaced.has("authors")) hidden.add("author");
  if (replaced.has("appleWebApp")) {
    hidden.add("mobile-web-app-capable");
    hidden.add("apple-mobile-web-app-title");
    hidden.add("apple-mobile-web-app-status-bar-style");
  }
  if (replaced.has("robots")) { hidden.add("robots"); hidden.add("googlebot"); }
  if (replaced.has("referrer")) hidden.add("referrer");
  if (replaced.has("formatDetection")) hidden.add("format-detection");
  // Next merges metadata.other by key, independently of structured fields.
  // Social projection changes the length of the middle of the array, so
  // identify the original custom tags before projecting, not by name alone.
  const verification = head.verificationRange && replaced.has("verification")
    ? new Set(head.meta.slice(...head.verificationRange)) : undefined;
  const custom = head.otherTags && new Set(head.meta.slice(...head.otherTags.range));
  const replacedKeys = new Set(below.flatMap(child => child?.otherTags?.keys ?? []));
  const meta = projectSocialTags(head, others, index).filter((tag, i) => {
    const name = tag["name"] ?? "";
    if (verification?.has(tag)) return false;
    if (custom?.has(tag)) return !replacedKeys.has(name);
    return i >= (head.structuredEnd ?? 0) || !hidden.has(name);
  });
  const base = head.metadataBase !== undefined ? head.metadataBase
    : others.slice(0, index).reverse().find(parent => parent?.metadataBase !== undefined)?.metadataBase;
  const pathname = matches.at(-1)?.pathname ?? "/";
  const social = head.socialUrl;
  if (social) {
    const at = meta.findIndex(tag => tag["property"] === "og:url");
    if (at >= 0) meta[at] = { property: "og:url", content: openGraphUrl(social.input, social.isUrl, base, pathname, slash, URL) };
  }
  // The last authored icons object (including {}) wins as a unit. Null
  // restores the nearest file in each category, including files that were
  // shadowed by an authored object in the same directory. Favicon is separate.
  const iconOwner = others.map(part => Boolean(part?.fields?.includes("icons"))).lastIndexOf(true);
  const useFiles = !others[iconOwner]?.authoredIcons;
  const replacedFiles = new Set(below.flatMap(child => child?.conventionIcons?.map(link => link["rel"]) ?? []));
  const links = head.links.flatMap((link, i) => {
    const alternate = head.alternateInputs?.values[i - head.alternateInputs.first];
    if (alternate) return replaced.has("alternates") ? [] : [{ ...link,
      href: alternateUrl(alternate.input, alternate.isUrl, base, pathname, slash, URL) }];
    if (head.iconRange && i >= head.iconRange[0] && i < head.iconRange[1] &&
        (useFiles || index !== iconOwner)) return [];
    if (i === head.manifestIndex && replaced.has("manifest")) return [];
    return replaced.has("appleWebApp") && link["rel"] === "apple-touch-startup-image" ? [] : [link];
  });
  if (useFiles && head.conventionIcons) {
    const selected = head.conventionIcons.filter(link => !replacedFiles.has(link["rel"]));
    links.splice(head.iconRange?.[0] ?? links.length, 0, ...selected);
  }
  const clear = below.some((child, offset) => child?.clearsTitle ||
    (child?.title === "" && !resolvedTitle(others, index + offset + 1)));
  const title = clear ? "" : resolvedTitle(others, index);
  const ownTitle = head.title !== undefined || head.meta.some(tag => "title" in tag);
  return { ...head, meta: ownTitle ? withTitle(meta, title ?? "") : meta, links };
}

/**
 * A route's `head` option: its head with the nearest parent's title template applied, as Next.js
 * does (`title: { template: "%s | Site" }` in a layout, `title: "About"` in a page below it).
 */
export function routeHead(
  head: RouteHead | undefined,
  { matches, match }: {
    matches: readonly { id: string; loaderData?: unknown; pathname?: string; status?: string; _notFound?: boolean }[];
    match: { id: string; error?: unknown; status?: string; _notFound?: boolean };
  },
  fallback?: { title?: string; defaultNotFound?: boolean },
): { meta: Meta[]; links: Link[] } {
  const index = matches.findIndex((m) => m.id === match.id);
  const isMissing = (entry: typeof match) => entry.status === "notFound" || entry._notFound;
  const missing = matches.some(isMissing);
  const browser = showsPageHead();
  // A notFound() shows at this match, the nearest not-found above what threw it: a layout's guard
  // or a page's loader. Next.js shows that 404 with the metadata of every segment down to the page,
  // so the heads of the layouts that did load below this match apply, then the one the 404 carries.
  // The router asks no route below this one for its head.
  const signal = notFoundData(match.error);
  const data = signal?.nextToStartUnmatched ? undefined : signal;
  if (data) {
    // The browser receives the boundary error, not the loaded descendants.
    // Keep segment provenance until projection; an early merge would lose a
    // relative canonical, explicit null, or the owner of a social family.
    data.notFoundLayouts ??= index < 0 ? [] : matches.slice(index + 1).flatMap(m => loadedHead(m.loaderData) ?? []);
    // The page's own head is for the browser: the HTML of a 404 has the layouts' on Next.js, for every agent.
    const page = asHead(data.notFoundPageHead);
    const own = browser ? page : undefined;
    // Recreate the missing segments for projection before combining their tags.
    // Concatenating raw heads would keep the parent's card fields and resolve
    // relative links against "/" instead of the requested document.
    const layouts = [head, ...data.notFoundLayouts, asHead(data.notFoundHead)].flatMap(part => part ?? []);
    const parents = matches.slice(0, Math.max(0, index));
    const pathname = matches.at(-1)?.pathname ?? "/";
    const project = (parts: RouteHead[]) => {
      const chain = [...parents, ...parts.map(part => ({ pathname, loaderData: { head: part } }))];
      return parts.map((part, offset) => inheritedHead(part, chain, parents.length + offset))
        .reduce<RouteHead | undefined>((base, part) => base ? overlayHead(base, part) : part, undefined);
    };
    head = project(own ? [...layouts, own] : layouts);
    // React leaves server-only head nodes in place on hydration. Identify
    // only our own social fields that disappear with the browser's page;
    // don't sweep a subsequent navigation's tags by property or name.
    if (!browser && head && page?.social) {
      const next = project([...layouts, page]);
      head = { ...head, meta: head.meta.map(tag => {
        const key = tag["property"] ?? tag["name"];
        return key && /^(?:og|twitter):/.test(key) && !next?.meta.some(item => (item["property"] ?? item["name"]) === key)
          ? { ...tag, "data-start-layout-card": "" } : tag;
      }) };
    }
    if (own && head && !swept.has(data)) {
      swept.add(data);
      for (const tag of document.head.querySelectorAll('meta[data-start-layout-card=""]:is([property^="og:"],[name^="twitter:"])')) tag.remove();
      dropServerTags(missing ? noindexTags(own.meta) : own.meta, missing ? noindexTags(head.meta) : head.meta);
    }
  }
  const resolved = head && (data ? head : inheritedHead(head, matches, index));
  let meta = resolved?.meta ?? [];
  const links = resolved?.links ?? [];
  // The fallback file's title is the server's head. Once hydrated, Next switches
  // back to the regular segment metadata. The built-in error page is different:
  // its fixed browser title wins after an explicit notFound(), not a route miss.
  const fallbackTitle = isMissing(match) && !browser ? fallback?.title : undefined;
  const title = fallbackTitle ?? ((data || index < 0) ? resolved?.title : undefined);
  if (title !== undefined) {
    const template = matches.slice(0, index < 0 ? matches.length : index).reverse()
      .map(entry => loadedHead(entry.loaderData)?.titleTemplate).find(Boolean);
    if (template || fallbackTitle !== undefined) meta = withTitle(meta, applyTitleTemplate(template, title));
  }
  if (browser && fallback?.defaultNotFound && isMissing(match) && match.error && !signal?.nextToStartUnmatched)
    meta = withTitle(meta, "404: This page could not be found.");
  return { meta: missing ? noindexTags(meta) : meta, links };
}

export function metadataToHead(metadata?: Metadata | null, viewport?: Viewport | null, fileImages?: FileImages): RouteHead {
  const meta: Meta[] = [];
  const links: Link[] = [];
  const fields = metadata ? specifiedFields(metadata) : [];
  const baseUrl = metadata?.metadataBase;
  // Only carry the public origin and path between loader results, never userinfo,
  // query parameters or fragments from an otherwise unused base.
  const metadataBase = baseUrl && /^https?:$/.test(baseUrl.protocol) ? baseUrl.origin + baseUrl.pathname : baseUrl === null ? null : undefined;
  const input = metadata?.openGraph?.url;
  const socialUrl = input ? { input: String(input), isUrl: input instanceof URL } : undefined;
  const authoredIcons = Boolean(metadata?.icons);
  let manifestIndex: number | undefined;
  let alternateInputs: RouteHead["alternateInputs"];
  let iconRange: [number, number] | undefined;
  let social: SocialSegment | undefined;
  let structuredEnd = 0;
  let verificationRange: RouteHead["verificationRange"];
  let otherTags: RouteHead["otherTags"];
  if (fileImages?.favicon) {
    const favicon = fileImages.favicon;
    const href = typeof favicon === "string" ? favicon : favicon.url;
    const sizes = typeof favicon === "string" ? undefined : favicon.sizes;
    links.push({ rel: "icon", href, type: "image/x-icon", ...(sizes === undefined ? {} : { sizes }) });
  }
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
    if (metadata.referrer) meta.push({ name: "referrer", content: metadata.referrer });
    if (metadata.robots) {
      const robots = robotsContent(metadata.robots);
      if (robots) meta.push({ name: "robots", content: robots });
      const bot = typeof metadata.robots === "object" && metadata.robots.googleBot;
      const google = bot && robotsContent(bot);
      if (google) meta.push({ name: "googlebot", content: google });
    }
    const detection = metadata.formatDetection && formatDetectionContent(metadata.formatDetection);
    if (detection) meta.push({ name: "format-detection", content: detection });
    const apple = resolveAppleWebApp(metadata.appleWebApp);
    if (apple) {
      if (apple.capable) meta.push({ name: "mobile-web-app-capable", content: "yes" });
      if (apple.title) meta.push({ name: "apple-mobile-web-app-title", content: apple.title });
      if (apple.statusBarStyle) meta.push({ name: "apple-mobile-web-app-status-bar-style", content: apple.statusBarStyle });
      for (const { url, media } of apple.startupImages)
        links.push({ rel: "apple-touch-startup-image", href: url, ...(media === undefined ? {} : { media }) });
    }
    const first = links.length;
    const values: { input: string; isUrl: boolean }[] = [];
    const resolve = (url: Url) => {
      values.push({ input: String(url), isUrl: url instanceof URL });
      return absolute(url, base) ?? "";
    };
    const canonical = metadata.alternates?.canonical;
    if (canonical) links.push({ rel: "canonical", href: resolve(typeof canonical === "object" && "url" in canonical ? canonical.url : canonical) });
    links.push(...alternateLinks(metadata.alternates, resolve));
    if (values.length) alternateInputs = { first, values };
    const icons = iconLinks(metadata.icons);
    if (icons.length) iconRange = [links.length, links.length + icons.length];
    links.push(...icons);
    const manifest = metadata.manifest?.toString();
    if (manifest) {
      manifestIndex = links.length;
      links.push({ rel: "manifest", href: manifest });
    }
    structuredEnd = meta.length;
    const segment = socialSegment(metadata, fileImages, meta.length);
    if (segment.description !== undefined || segment.openGraph !== undefined || segment.twitter !== undefined ||
      segment.openGraphFile || segment.twitterFile) {
      const url = socialUrl ? openGraphUrl(socialUrl.input, socialUrl.isUrl, metadataBase, "/", slash, URL) : undefined;
      const families: SocialFamilies = {};
      mergeSocialSegment(families, segment, 0);
      const resolved = resolveSocialDefaults({ title, description: families.description }, families.openGraph?.fields, families.twitter?.fields);
      meta.push(...socialTags(families, resolved, url));
      segment.range[1] = meta.length;
      social = segment;
    }
    const verificationStart = meta.length;
    for (const [name, value] of Object.entries(metadata.verification ?? {})) {
      for (const content of list(value)) meta.push({ name: name === "google" ? "google-site-verification" : name, content });
    }
    if (meta.length > verificationStart) verificationRange = [verificationStart, meta.length];
    const otherStart = meta.length;
    for (const [name, value] of Object.entries(metadata.other ?? {})) {
      for (const content of list(value)) if (content != null && content !== "") meta.push({ name, content: String(content) });
    }
    if (metadata.other) otherTags = { range: [otherStart, meta.length], keys: Object.keys(metadata.other) };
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
    if (viewport.colorScheme) meta.push({ name: "color-scheme", content: viewport.colorScheme });
  }
  const head: RouteHead = { meta, links };
  if (viewport && "themeColor" in viewport)
    head.themeColors = list(viewport.themeColor).map(color => typeof color === "string" ? { color }
      : { color: color.color, ...(color.media ? { media: color.media } : {}) });
  if (metadataBase !== undefined) head.metadataBase = metadataBase;
  if (alternateInputs) head.alternateInputs = alternateInputs;
  if (socialUrl) head.socialUrl = socialUrl;
  if (social) head.social = social;
  if (fields.length) head.fields = fields;
  if (structuredEnd && fields.length) head.structuredEnd = structuredEnd;
  if (verificationRange) head.verificationRange = verificationRange;
  if (otherTags) head.otherTags = otherTags;
  if (iconRange) head.iconRange = iconRange;
  if (authoredIcons) head.authoredIcons = true;
  if (fileImages?.icon || fileImages?.apple) head.conventionIcons = iconLinks(withFileImages({}, fileImages).icons);
  if (manifestIndex !== undefined) head.manifestIndex = manifestIndex;
  const own = metadata?.title;
  if ((own == null && metadata && Object.hasOwn(metadata, "title")) || (own && typeof own === "object" && !own.absolute && own.default === undefined)) head.clearsTitle = true;
  if (typeof own === "string") head.title = own;
  else if (own && !own.absolute && own.default !== undefined) head.title = own.default;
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
