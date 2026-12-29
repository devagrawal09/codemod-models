// Pure Next 16 field resolution, shared with the migrated app. Keep this module
// self-contained: metadata can be computed at request time, not just at migration.
type StartupImage = string | { url: string; media?: string | undefined };
export type AppleWebApp = boolean | {
  capable?: boolean | undefined;
  title?: string | undefined;
  statusBarStyle?: "default" | "black" | "black-translucent" | undefined;
  startupImage?: StartupImage | StartupImage[] | undefined;
};

/** The boolean form enables the app without specifying a status-bar style. */
export function resolveAppleWebApp(value: AppleWebApp | null | undefined) {
  if (!value) return null;
  const options = value === true ? {} : value;
  const images = options.startupImage;
  return {
    capable: !("capable" in options) || Boolean(options.capable),
    title: options.title,
    statusBarStyle: value === true ? undefined : options.statusBarStyle || "default",
    startupImages: (Array.isArray(images) ? images : images ? [images] : []).map(image =>
      typeof image === "string" ? { url: image, media: undefined } : image),
  };
}

export type Referrer = "no-referrer" | "origin" | "no-referrer-when-downgrade" | "origin-when-cross-origin" |
  "same-origin" | "strict-origin" | "strict-origin-when-cross-origin";
export type FormatDetection = Partial<Record<"telephone" | "date" | "address" | "email" | "url", boolean | undefined>>;

export function formatDetectionContent(options: FormatDetection) {
  return (["telephone", "date", "address", "email", "url"] as const)
    .filter(field => options[field] === false).map(field => `${field}=no`).join(", ");
}

type Directives = {
  index?: boolean | undefined;
  follow?: boolean | undefined;
  noindex?: never | undefined;
  nofollow?: never | undefined;
  noarchive?: boolean | undefined;
  nosnippet?: boolean | undefined;
  noimageindex?: boolean | undefined;
  nocache?: boolean | undefined;
  notranslate?: boolean | undefined;
  indexifembedded?: boolean | undefined;
  nositelinkssearchbox?: boolean | undefined;
  unavailable_after?: string | undefined;
  "max-video-preview"?: number | string | undefined;
  "max-image-preview"?: "none" | "standard" | "large" | undefined;
  "max-snippet"?: number | undefined;
};
export type Robots = string | (Directives & { googleBot?: string | Directives | undefined });

/** Next orders directives by field, not object insertion order. Zero is a limit. */
export function robotsContent(value: string | Directives): string {
  if (typeof value === "string") return value;
  const parts: string[] = [];
  for (const name of ["index", "follow"] as const) {
    if (typeof value[name] === "boolean") parts.push(value[name] ? name : `no${name}`);
  }
  for (const name of ["noarchive", "nosnippet", "noimageindex", "nocache", "notranslate", "indexifembedded",
    "nositelinkssearchbox", "unavailable_after", "max-video-preview", "max-image-preview", "max-snippet"] as const) {
    const directive = value[name];
    if (directive !== undefined && directive !== false) parts.push(directive === true ? name : `${name}:${directive}`);
  }
  return parts.join(", ");
}

/** Next resolves the icon family as a unit. A favicon is handled separately. */
export function selectIcons<T>(authored: T | null | undefined, convention: T): T {
  return authored ?? convention;
}

/** A child that specifies one of these fields replaces the whole parent field,
 * including its omitted subfields. Null and false differ from an absent key. */
export type HeadField = "appleWebApp" | "referrer" | "formatDetection" | "robots" | "icons" | "openGraph" | "alternates" | "description" | "manifest"
  | "applicationName" | "authors" | "creator" | "publisher" | "keywords" | "verification";
export function specifiedFields(value: object): HeadField[] {
  return (["appleWebApp", "referrer", "formatDetection", "robots", "icons", "openGraph", "alternates", "description", "manifest",
    "applicationName", "authors", "creator", "publisher", "keywords", "verification"] as const)
    .filter(key => Object.hasOwn(value, key));
}

export type SocialFields<Image> = {
  title?: string | null | undefined;
  description?: string | null | undefined;
  /** Undefined allows Twitter to fall back to OG; an empty resolved list does not. */
  images?: readonly Image[] | undefined;
};

export type TwitterFields<Image> = SocialFields<Image> & { card?: string | undefined };

export function resolveTwitterCard<Image>(twitter: TwitterFields<Image>) {
  return twitter.card || (twitter.images?.length ? "summary_large_image" : "summary");
}

/** Next fills social metadata after merging the matched segments. The page
 * title here is already resolved (including any applicable title template). */
export function resolveSocialDefaults<Image>(
  page: Pick<SocialFields<Image>, "title" | "description">,
  openGraph: SocialFields<Image> | null | undefined,
  twitter: TwitterFields<Image> | null | undefined,
) {
  const title = openGraph?.title || page.title || undefined;
  const description = openGraph?.description || page.description || undefined;
  return {
    openGraph: openGraph ? { title, description, images: openGraph.images } : undefined,
    twitter: twitter || openGraph ? {
      title: twitter?.title || title,
      description: twitter?.description || description,
      images: twitter?.images ?? openGraph?.images,
      // Next picks the card when it resolves an authored Twitter object, before
      // filling its missing images from OG. A synthesized card sees OG images.
      card: resolveTwitterCard(twitter ?? { images: openGraph?.images }),
    } : undefined,
  };
}

// A structural URL constructor keeps the model independent of DOM or Node types.
type WebUrl = { href: string; origin: string; pathname: string; search: string };

/** Image paths join to the owning segment's metadataBase directory. Unlike
 * an OG page URL, a leading "./" does not refer to the current page. */
export function inheritedSocialImageUrl(
  input: string, base: string, Url: new (input: string, base?: string) => WebUrl,
): string {
  try { if (new Url(input).href) return input; } catch { /* A relative image. */ }
  const parent = new Url(base);
  const joined = `${parent.pathname}/${input}`;
  const parts: string[] = [];
  for (const part of joined.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  const path = `/${parts.join("/")}${parts.length && joined.endsWith("/") ? "/" : ""}`;
  return new Url(path, parent.href).href;
}

/** Next resolves ./ against the leaf first, then joins the result (including
 * root-relative paths) to metadataBase's directory, not the origin alone. */
export function openGraphUrl(
  input: string, isUrl: boolean, base: string | null | undefined, pathname: string,
  trailingSlash: boolean, Url: new (input: string, base?: string) => WebUrl,
): string {
  let text = input;
  if (!isUrl && text.startsWith("./")) {
    const path = `${pathname.replace(/\/+$/, "")}/${text}`;
    text = new Url(`https://relative.invalid${path}`).href.slice("https://relative.invalid".length);
    if (text.length > 1 && text.endsWith("/")) text = text.slice(0, -1);
  }
  let result: WebUrl | undefined;
  const parent = base ? new Url(base) : undefined;
  if (isUrl || parent) {
    try { result = new Url(text); } catch {
      if (parent) {
        const joined = `${parent.pathname}/${text}`.replace(/\/{2,}/g, "/");
        result = new Url(joined, parent.origin);
      }
    }
    if (result) text = result.pathname === "/" && !result.search ? result.origin : result.href;
  }
  if (!trailingSlash || text.endsWith("/") || text.includes("?") || text.startsWith("/")) return text;
  try {
    const target = new Url(text);
    const file = !target.pathname.startsWith("/.well-known/") && /\.\w+$/.test(target.pathname);
    if (!file && (!parent || parent.origin === target.origin)) return `${text}/`;
  } catch { /* A relative value without a metadataBase stays relative. */ }
  return text;
}

/** Next treats a URL object used as an alternate as a base for the current
 * page. A fully qualified string, in contrast, names the exact document. */
export function alternateUrl(
  input: string, isUrl: boolean, base: string | null | undefined, pathname: string,
  trailingSlash: boolean, Url: new (input: string, base?: string) => WebUrl,
): string {
  if (!isUrl) return openGraphUrl(input, false, base, pathname, trailingSlash, Url);
  const source = new Url(input);
  // Router index matches end in a slash, even for a slashless document.
  // Strip that marker before applying Next's origin/file/query slash rules.
  const leaf = pathname.endsWith("/") && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
  const target = new Url(leaf, source.href);
  target.search = source.search;
  return openGraphUrl(target.href, true, base, pathname, trailingSlash, Url);
}

/** Every slot in the inherited template is replaced, including repeated ones. */
export function applyTitleTemplate(template: string | undefined, title: string): string {
  return template ? template.replace(/%s/g, title) : title;
}
