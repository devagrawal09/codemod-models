import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

// The app resolves extensionless imports through its bundler.
registerHooks({ resolve(specifier, context, next) {
  try { return next(specifier, context); }
  catch (error) {
    if (specifier.startsWith(".") && !/\.tsx?$/.test(specifier)) return next(`${specifier}.ts`, context);
    throw error;
  }
} });
const { metadataToHead } = await import("../stand-ins/metadata.ts");

test("nested missing layouts retain URL provenance, clear fields and keep noindex local", async () => {
  const { routeHead } = await import("../stand-ins/metadata.ts");
  const root = metadataToHead({ manifest: "/old", robots: "index, follow" });
  const inner = metadataToHead({ metadataBase: new URL("https://shelf.test"), alternates: { canonical: "./" } });
  const error = { isNotFound: true, data: { notFoundHead: metadataToHead({ manifest: null }) } };
  const match = { id: "root", loaderData: { head: root }, _notFound: true, error };
  const matches = [match, { id: "inner", pathname: "/library/book", loaderData: { head: inner } }];
  for (const source of [matches, [{ ...match, pathname: "/library/book" }]]) {
    const missing = routeHead(root, { match, matches: source });
    assert.ok(missing.meta.some(tag => tag.name === "robots" && tag.content === "noindex, follow"));
    assert.deepEqual(missing.links, [{ rel: "canonical", href: "https://shelf.test/library/book" }]);
  }
  const normal = { id: "root", loaderData: { head: root } };
  const restored = routeHead(root, { match: normal, matches: [normal] });
  assert.ok(restored.meta.some(tag => tag.name === "robots" && tag.content === "index, follow"));
});

test("missing routes project relative URLs, replace social families and clear inherited manifests", async () => {
  const { routeHead } = await import("../stand-ins/metadata.ts");
  const layout = metadataToHead({ metadataBase: new URL("https://books.test"), manifest: "/library.webmanifest",
    alternates: { canonical: "./" }, openGraph: { url: "./", siteName: "Library" }, robots: "index, nofollow" });
  for (const manifest of [null, "/branch.webmanifest"]) {
    const data = { notFoundHead: metadataToHead({ openGraph: { title: "Branch" }, manifest }) };
    const root = { id: "root", pathname: "/", _notFound: true, loaderData: { head: layout }, error: { isNotFound: true, data } };
    const matches = [root, { id: "leaf", pathname: "/closed" }];
    const result = routeHead(layout, { matches, match: root });
    assert.deepEqual(result.links, [{ rel: "canonical", href: "https://books.test/closed" }, ...(manifest ? [{ rel: "manifest", href: manifest }] : [])]);
    assert.ok(!result.meta.some(tag => ["og:site_name", "og:url"].includes(tag.property ?? "")));
    assert.ok(result.meta.some(tag => tag.name === "robots" && tag.content === "noindex, nofollow"));
    assert.ok(layout.meta.some(tag => tag.name === "robots" && tag.content === "index, nofollow"));
  }
});

test("only server card properties superseded on a missing page are transient", async () => {
  const { routeHead } = await import("../stand-ins/metadata.ts");
  const layout = metadataToHead({ openGraph: { siteName: "Stacks", url: "./", title: "Catalog" } });
  const page = metadataToHead({ openGraph: { title: "Unknown book" } });
  const match = { id: "root", _notFound: true, error: { isNotFound: true, data: { notFoundPageHead: page } } };
  const result = routeHead(layout, { match, matches: [match] });
  assert.deepEqual(result.meta.filter(tag => "data-start-layout-card" in tag).map(tag => tag.property).sort(),
    ["og:site_name", "og:url"]);
  assert.ok(layout.meta.every(tag => !("data-start-layout-card" in tag)));
});

test("viewport colors stay ordered outside named-tag deduplication, and navigation replaces the list", async () => {
  const { documentThemeColors } = await import("../stand-ins/metadata.ts");
  const themeColor = [{ media: "(prefers-color-scheme: light)", color: "ivory" }, { media: "(prefers-color-scheme: dark)", color: "navy" }];
  const root = { loaderData: { head: metadataToHead(undefined, { themeColor }) } };
  assert.ok(!root.loaderData.head.meta.some(tag => tag.name === "theme-color"));
  const page = (viewport: Parameters<typeof metadataToHead>[1]) =>
    ({ loaderData: { ok: true, value: { head: metadataToHead(undefined, viewport) } } });
  assert.deepEqual(documentThemeColors([root, page({ width: 640 })]), themeColor);
  assert.deepEqual(documentThemeColors([root, page({ themeColor: "teal" })]), [{ color: "teal" }]);
  assert.deepEqual(documentThemeColors([root, page({ themeColor: [] })]), []);
  assert.deepEqual(documentThemeColors([root, page({ themeColor: null })]), []);
  assert.deepEqual(documentThemeColors([root]), themeColor);
  const cached = page({ themeColor: "red" });
  assert.deepEqual(documentThemeColors([{ ...root, _notFound: true }, cached]), themeColor);
  assert.deepEqual(documentThemeColors([{ ...root, status: "error" }, cached]), themeColor);
  assert.deepEqual(documentThemeColors([{ ...root, _assetEnd: 1 }, cached]), themeColor);
});

test("a guarded 404 takes the throwing layout's colors before the browser page override", async () => {
  const { documentThemeColors, routeHead } = await import("../stand-ins/metadata.ts");
  const palette = (themeColor: string) => metadataToHead(undefined, { themeColor });
  const data = { notFoundHead: palette("navy"), notFoundPageHead: palette("tomato") };
  const root = { id: "root", loaderData: { head: palette("linen") }, error: { isNotFound: true, data } };
  const matches = [root, { id: "inner", loaderData: { head: palette("gold") } }];
  routeHead(root.loaderData.head, { match: root, matches });
  assert.deepEqual(documentThemeColors(matches), [{ color: "navy" }]);
  assert.deepEqual(documentThemeColors(matches, false), [{ color: "navy" }]);
  assert.deepEqual(documentThemeColors(matches, true), [{ color: "tomato" }]);
});

test("the manifest file uses the deployment path but page URLs and null override it", async () => {
  const { fileManifest, routeHead } = await import("../stand-ins/metadata.ts");
  const root = { id: "root", loaderData: { head: metadataToHead(fileManifest(undefined, "/manifest.webmanifest", "/studio")) } };
  for (const [child, href] of [
    [{}, "/studio/manifest.webmanifest"], [{ manifest: "/guide.webmanifest" }, "/guide.webmanifest"],
    [{ manifest: "https://example.org/site.webmanifest" }, "https://example.org/site.webmanifest"], [{ manifest: null }, null],
  ] as const) {
    const matches = [root, { id: "page", loaderData: { head: metadataToHead(child) } }];
    assert.deepEqual(matches.flatMap(match => routeHead(match.loaderData.head, { match, matches }).links),
      href ? [{ rel: "manifest", href }] : []);
  }
  assert.equal(fileManifest({ manifest: "/other" }, "/manifest.json", "").manifest, "/manifest.json");
});

// Next 16.2.0: static metadata and generateMetadata on pages and layouts.
test("Apple object defaults differ from boolean enablement; startup images retain media", () => {
  const capable = { name: "mobile-web-app-capable", content: "yes" };
  const title = { name: "apple-mobile-web-app-title", content: "Orchard Desk" };
  const style = { name: "apple-mobile-web-app-status-bar-style", content: "default" };
  const head = metadataToHead({ appleWebApp: {
    title: title.content, statusBarStyle: "black-translucent",
    startupImage: ["/plain.png", { url: "/wake.png", media: "(orientation: portrait)" }],
  } });
  assert.deepEqual(head.meta, [capable, title, { ...style, content: "black-translucent" }]);
  assert.deepEqual(head.links, [
    { rel: "apple-touch-startup-image", href: "/plain.png" },
    { rel: "apple-touch-startup-image", href: "/wake.png", media: "(orientation: portrait)" },
  ]);
  assert.deepEqual(metadataToHead({ appleWebApp: { capable: false, title: title.content } }).meta, [title, style]);
  assert.deepEqual(metadataToHead({ appleWebApp: {} }).meta, [capable, style]);
  assert.deepEqual(metadataToHead({ appleWebApp: true }).meta, [capable]);
  for (const appleWebApp of [false, null, undefined]) assert.deepEqual(metadataToHead({ appleWebApp }).meta, []);
});

test("an explicit referrer policy reaches the head, not the document URL", () => {
  for (const referrer of ["no-referrer", "strict-origin", "strict-origin-when-cross-origin"] as const)
    assert.deepEqual(metadataToHead({ referrer }).meta, [{ name: "referrer", content: referrer }]);
  assert.deepEqual(metadataToHead({ referrer: null }).meta, []);
});

test("robots and Googlebot retain distinct directives, negative instructions and zero limits", () => {
  assert.deepEqual(metadataToHead({ robots: {
    index: true, follow: true,
    googleBot: { index: false, follow: true, "max-image-preview": "large", "max-snippet": 27, "max-video-preview": 0 },
  } }).meta, [
    { name: "robots", content: "index, follow" },
    { name: "googlebot", content: "noindex, follow, max-video-preview:0, max-image-preview:large, max-snippet:27" },
  ]);
  assert.deepEqual(metadataToHead({ robots: { googleBot: "noindex" } }).meta, [{ name: "googlebot", content: "noindex" }]);
  assert.deepEqual(metadataToHead({ robots: "nofollow" }).meta, [{ name: "robots", content: "nofollow" }]);
  assert.deepEqual(metadataToHead({ robots: {} }).meta, []);
});

test("format detection opts out only for explicit false in Next's order", () => {
  assert.deepEqual(metadataToHead({ formatDetection: { url: false, address: false, email: true, telephone: false } }).meta,
    [{ name: "format-detection", content: "telephone=no, address=no, url=no" }]);
  assert.deepEqual(metadataToHead({ formatDetection: { telephone: true } }).meta, []);
});
test("metadataBase doesn't absolutize authored icons", () => {
  const metadataBase = new URL("https://assets.example.test/catalog/v2/");
  const icons = { icon: [{ url: "/glyph.svg", type: "image/svg+xml" }, { url: "./badge.png", sizes: "32x32" }], apple: "/touch.png" };
  assert.deepEqual(metadataToHead({ metadataBase, icons }).links, [
    { rel: "icon", href: "/glyph.svg", type: "image/svg+xml" },
    { rel: "icon", href: "./badge.png", sizes: "32x32" },
    { rel: "apple-touch-icon", href: "/touch.png" },
  ]);
});

test("explicit icons are not discarded in the presence of file conventions", () => {
  const files = { icon: "/icon.png", apple: "/apple-icon.png" };
  const explicit = [{ url: "/dock.png", sizes: "192x192" }, { url: "/dock-large.png", sizes: "512x512" }];
  assert.deepEqual(metadataToHead({ icons: { icon: explicit } }, undefined, files).links, [
    { rel: "icon", href: "/dock.png", sizes: "192x192" }, { rel: "icon", href: "/dock-large.png", sizes: "512x512" },
  ]);
  assert.deepEqual(metadataToHead({ icons: { shortcut: "/key.ico" } }, undefined, files).links,
    [{ rel: "shortcut icon", href: "/key.ico" }]);
  assert.deepEqual(metadataToHead({}, undefined, files).links, [
    { rel: "icon", href: "/icon.png" }, { rel: "apple-touch-icon", href: "/apple-icon.png" },
  ]);
});

const { routeHead } = await import("../stand-ins/metadata.ts");

test("clear or replace the whole policy family without dropping unrelated parent metadata", () => {
  const parent = metadataToHead({
    appleWebApp: { title: "Desk", startupImage: "/splash.png" }, referrer: "same-origin", robots: { index: true, googleBot: "noarchive" },
    formatDetection: { telephone: false }, icons: ["/base.svg"], description: "Keep me",
  });
  const child = metadataToHead({ appleWebApp: false, referrer: null, robots: "none", formatDetection: { telephone: true }, icons: ["/child.svg"] });
  const matches = [{ id: "shell", loaderData: { head: parent } }, { id: "leaf", loaderData: { head: child } }];
  assert.deepEqual(routeHead(parent, { matches, match: matches[0]! }), { meta: [{ name: "description", content: "Keep me" }], links: [] });
  assert.deepEqual(routeHead(child, { matches, match: matches[1]! }), { meta: [{ name: "robots", content: "none" }], links: [{ rel: "icon", href: "/child.svg" }] });
  const sibling = [{ id: "shell", loaderData: { head: parent } }, { id: "other", loaderData: {} }];
  assert.deepEqual(routeHead(parent, { matches: sibling, match: sibling[0]! }), { meta: parent.meta, links: parent.links });
});

test("Open Graph spelling depends on the URL input, inherited base and current leaf", () => {
  const origin = "https://journal.example";
  const layout = metadataToHead({ metadataBase: new URL(origin + "/public/") });
  const resolve = (url: URL | string, inherit: boolean) => {
    const page = metadataToHead({ openGraph: { url } });
    const match = { id: "article", pathname: "/notes", loaderData: { head: page } };
    const matches = [...(inherit ? [{ id: "layout", loaderData: { head: layout } }] : []), match];
    return routeHead(page, { matches, match }).meta.find(tag => tag.property === "og:url")?.content;
  };
  assert.equal(resolve(origin + "/", false), origin + "/");
  assert.equal(resolve(new URL(origin), false), origin);
  assert.equal(resolve(origin + "/", true), origin);
  assert.equal(resolve("/sheet", true), origin + "/public/sheet");
  assert.equal(resolve("./entry", true), origin + "/public/notes/entry");
  assert.equal(resolve(origin + "/?item=1&sort=new", true), origin + "/?item=1&sort=new");
});

test("document-relative canonical and social URLs follow the leaf, not a cached layout path", () => {
  const layout = metadataToHead({ metadataBase: new URL("https://host.test/editions"),
    alternates: { canonical: "./" }, openGraph: { url: "./" } });
  const project = (pathname: string, child: Parameters<typeof metadataToHead>[0]) => {
    const leaf = metadataToHead(child);
    const matches = [{ id: "shell", pathname: "/", loaderData: { head: layout } }, { id: "leaf", pathname, loaderData: { head: leaf } }];
    return [routeHead(layout, { matches, match: matches[0]! }), routeHead(leaf, { matches, match: matches[1]! })];
  };
  const own = project("/notes/day", { alternates: { canonical: "./", languages: {
    it: "./it", zh: new URL("https://mirror.test/home?q=1"), es: "https://mirror.test/original",
  } } });
  assert.deepEqual(own.flatMap(output => output.links), [
    { rel: "canonical", href: "https://host.test/editions/notes/day" },
    { rel: "alternate", hrefLang: "it", href: "https://host.test/editions/notes/day/it" },
    { rel: "alternate", hrefLang: "zh", href: "https://mirror.test/notes/day?q=1" },
    { rel: "alternate", hrefLang: "es", href: "https://mirror.test/original" },
  ]);
  assert.equal(own.flatMap(output => output.meta).find(tag => tag.property === "og:url")?.content, "https://host.test/editions/notes/day");
  assert.deepEqual(project("/clear", { alternates: null }).flatMap(output => output.links), []);
  assert.deepEqual(project("/sibling", {}).flatMap(output => output.links), [{ rel: "canonical", href: "https://host.test/editions/sibling" }]);
});

test("a null title clears an ancestor; repeated template slots apply to a normal title only", () => {
  const shell = metadataToHead({ title: { default: "Kept", template: "%s / %s" } });
  const titles = (title: Parameters<typeof metadataToHead>[0]) => {
    const leaf = metadataToHead(title);
    const matches = [{ id: "parent", loaderData: { head: shell } }, { id: "child", loaderData: { head: leaf } }];
    return matches.flatMap(match => routeHead(match.loaderData.head, { matches, match }).meta.flatMap(tag => tag.title ?? []));
  };
  assert.deepEqual(titles({ title: null }), []);
  assert.equal(titles({ title: "Day" }).at(-1), "Day / Day");
  assert.equal(titles({ title: { absolute: "Night" } }).at(-1), "Night");
  assert.deepEqual(titles({}), ["Kept"]);
});

test("page titles use the nearest earlier segment, not a layout in the page's own folder", () => {
  const root = metadataToHead({ title: { default: "Root", template: "Root[%s]" } });
  const child = metadataToHead({ title: { default: "Child", template: "Child[%s]" } });
  const project = (layouts: (typeof root)[], sameSegmentLayout: boolean, value: Parameters<typeof metadataToHead>[0]) => {
    const page = { ...metadataToHead(value), sameSegmentLayout };
    const matches = [...layouts, page].map((head, index) => ({ id: String(index), loaderData: { head } }));
    return matches.flatMap(match => routeHead(match.loaderData.head, { matches, match }).meta.flatMap(tag => tag.title ?? [])).at(-1);
  };
  const page = { title: "Page" };
  assert.equal(project([root], true, page), "Page");
  assert.equal(project([root], false, page), "Root[Page]");
  assert.equal(project([root, child], true, page), "Root[Page]");
  assert.equal(project([root, child], true, {}), "Root[Child]");
  assert.equal(project([root, child], false, page), "Child[Page]");
  assert.equal(project([root, metadataToHead({ title: "No template" })], false, page), "Page");
  assert.equal(project([root, child], true, { title: "" }), "Root[]");
  assert.equal(project([root], true, { title: "" }), undefined);
  assert.equal(project([root], false, { title: { template: "Next[%s]" } }), undefined);
  assert.equal(project([root], false, { title: { absolute: "", default: "Page" } }), "Root[Page]");
});

test("an explicit empty or null document description clears the inherited tag", () => {
  const parent = metadataToHead({ description: "Inherited" });
  for (const value of [{ description: null }, { description: "" }, {}]) {
    const child = metadataToHead(value);
    const matches = [{ id: "parent", loaderData: { head: parent } }, { id: "child", loaderData: { head: child } }];
    const tags = routeHead(parent, { matches, match: matches[0]! }).meta;
    assert.deepEqual(tags, "description" in value ? [] : [{ name: "description", content: "Inherited" }]);
  }
});

test("file icons select the nearest regular and Apple family independently", () => {
  const parent = metadataToHead({}, undefined, { icon: "/icon.svg", apple: "/apple-icon.png", favicon: "/favicon.ico" });
  const project = (leaf: typeof parent) => {
    const matches = [parent, leaf].map((head, i) => ({ id: String(i), loaderData: { head } }));
    return matches.flatMap(match => routeHead(match.loaderData.head, { matches, match }).links.map(link => link.href));
  };
  assert.deepEqual(project(metadataToHead({}, undefined, { apple: "/item/apple-icon.png" })),
    ["/favicon.ico", "/icon.svg", "/item/apple-icon.png"]);
  assert.deepEqual(project(metadataToHead({}, undefined, { icon: "/item/icon.svg" })),
    ["/favicon.ico", "/apple-icon.png", "/item/icon.svg"]);
  assert.deepEqual(project(metadataToHead({ icons: { apple: "/authored.png" } })), ["/favicon.ico", "/authored.png"]);
});

test("structured resets and same-named other tags belong to independent metadata fields", () => {
  type Input = Parameters<typeof metadataToHead>[0];
  const project = (parent: Input, child: Input, name: string) => {
    const matches = [parent, child].map((value, i) => ({ id: String(i), loaderData: { head: metadataToHead(value) } }));
    return matches.flatMap(match => routeHead(match.loaderData.head, { matches, match }).meta)
      .filter(tag => tag.name === name).map(tag => tag.content);
  };
  for (const [name, field, value, content] of [
    ["robots", "robots", "nofollow", "nofollow"],
    ["googlebot", "robots", { googleBot: "nofollow" }, "nofollow"],
    ["referrer", "referrer", "origin", "origin"],
    ["twitter:title", "twitter", { title: "Signed" }, "Signed"],
    ["description", "description", "Brief", "Brief"],
    ["apple-mobile-web-app-title", "appleWebApp", { title: "Mobile" }, "Mobile"],
    ["format-detection", "formatDetection", { telephone: false }, "telephone=no"],
  ] as const) {
    const custom = { other: { [name]: "noindex" } };
    const structured = { [field]: value };
    assert.deepEqual(project(custom, { [field]: null }, name), ["noindex"], name);
    assert.deepEqual(project({ ...custom, ...structured }, { [field]: null }, name), ["noindex"], name);
    assert.deepEqual(project(structured, custom, name), [content, "noindex"], name);
    assert.deepEqual(project(custom, { other: { [name]: "private" } }, name), ["private"], name);
  }
});

test("empty custom values clear only their own key, manifest replaces, and null icons fall back to files", () => {
  const project = (...heads: ReturnType<typeof metadataToHead>[]) => {
    const matches = heads.map((head, i) => ({ id: String(i), loaderData: { head } }));
    return matches.map(match => routeHead(match.loaderData.head, { matches, match }));
  };
  const root = metadataToHead({ manifest: "/a", robots: "noindex", other: { robots: "custom" } }, undefined, { icon: "/file.svg" });
  const reset = project(root, metadataToHead({ icons: null, manifest: null, other: { robots: "" } }));
  assert.deepEqual(reset.flatMap(value => value.meta), [{ name: "robots", content: "noindex" }]);
  assert.deepEqual(reset.flatMap(value => value.links.map(tag => tag.href)), ["/file.svg"]);
  const replaced = project(root, metadataToHead({ icons: {}, manifest: "/b" }));
  assert.deepEqual(replaced.flatMap(value => value.links.map(tag => tag.href)), ["/b"]);
  const authored = metadataToHead({ icons: "/own.svg" }, undefined, { icon: "/file.svg" });
  const fallback = project(authored, metadataToHead({ icons: null }, undefined, { apple: "/apple.png" }));
  assert.deepEqual(fallback.flatMap(value => value.links.map(tag => tag.href)), ["/file.svg", "/apple.png"]);
});

test("resets remove only the originating structured, verification or custom tags", () => {
  const parent = metadataToHead({ title: "Old", applicationName: "Shell", authors: [{ name: "A" }],
    creator: "C", publisher: "P", keywords: ["garden"], verification: { google: "old" },
    other: { "google-site-verification": "manual", author: "manual", robots: "noindex" } });
  const child = metadataToHead({ title: undefined, applicationName: null, authors: [], creator: null,
    publisher: null, keywords: null, verification: null, other: { robots: ["", 0, "allow", ""] } });
  const matches = [parent, child].map((head, i) => ({ id: String(i), loaderData: { head } }));
  assert.deepEqual(matches.flatMap(match => routeHead(match.loaderData.head, { matches, match }).meta), [
    { name: "google-site-verification", content: "manual" }, { name: "author", content: "manual" },
    { name: "robots", content: "0" }, { name: "robots", content: "allow" },
  ]);
});
