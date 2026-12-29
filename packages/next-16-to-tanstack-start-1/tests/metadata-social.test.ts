import assert from "node:assert/strict";
import { test } from "node:test";
import { metadataToHead, routeHead, type FileImages, type Metadata } from "../stand-ins/metadata.ts";

// Inspect all participating matches, not just the leaf: the generated layout
// head must not retain a second, stale copy of any social tag.
const socialWithFiles = (...segments: [metadata?: Metadata, files?: FileImages][]) => {
  const matches = segments.map(([metadata, files], i) => ({
    id: String(i), pathname: "/notes",
    loaderData: { head: metadata === undefined && files === undefined ? undefined : metadataToHead(metadata, undefined, files) },
  }));
  return matches.flatMap(match => routeHead(match.loaderData.head, { matches, match }).meta)
    .flatMap(tag => {
      const key = tag["name"] ?? tag["property"];
      return key && /^(og|twitter):/.test(key) ? [`${key}=${tag["content"]}`] : [];
    }).sort();
};
const social = (...segments: (Metadata | undefined)[]) =>
  socialWithFiles(...segments.map((metadata): [Metadata | undefined] => [metadata]));

const shell: Metadata = {
  title: { default: "Almanac", template: "%s | Almanac" },
  description: "Almanac description",
  openGraph: { siteName: "Almanac" },
};

test("inherited OG defaults use the final templated title and description of a matched path", () => {
  assert.deepEqual(social(shell, { title: "Notes", description: "Field notes" }), [
    "og:description=Field notes", "og:site_name=Almanac", "og:title=Notes | Almanac",
    "twitter:card=summary", "twitter:description=Field notes", "twitter:title=Notes | Almanac",
  ]);
  assert.deepEqual(social(shell, { title: { default: "Maps", template: "%s then %s" }, description: "Maps description" }, { title: "Atlas" }), [
    "og:description=Maps description", "og:site_name=Almanac", "og:title=Atlas then Atlas",
    "twitter:card=summary", "twitter:description=Maps description", "twitter:title=Atlas then Atlas",
  ]);
  assert.deepEqual(social(shell, undefined), [
    "og:description=Almanac description", "og:site_name=Almanac", "og:title=Almanac",
    "twitter:card=summary", "twitter:description=Almanac description", "twitter:title=Almanac",
  ]);
});

test("explicit social title, description and type are preserved even when the page overrides its metadata", () => {
  assert.deepEqual(social({
    ...shell, openGraph: { type: "website", title: "OG heading", description: "OG description" },
    twitter: { title: "Twitter heading", card: "summary_large_image" },
  }, { title: "Notes", description: "Field notes" }), [
    "og:description=OG description", "og:title=OG heading", "og:type=website",
    "twitter:card=summary_large_image", "twitter:description=OG description", "twitter:title=Twitter heading",
  ]);
});

test("cleared and absent families do not leave behind generated defaults", () => {
  assert.deepEqual(social(shell, { openGraph: null }), []);
  assert.deepEqual(social({ title: "Plain page", description: "Plain description" }), []);
  assert.deepEqual(social(shell, { title: null, description: null }), ["og:site_name=Almanac", "twitter:card=summary"]);
  assert.deepEqual(social(shell, { openGraph: {}, twitter: { description: "Twitter description" } }), [
    "og:description=Almanac description", "og:title=Almanac",
    "twitter:card=summary", "twitter:description=Twitter description", "twitter:title=Almanac",
  ]);
});

test("implicit card size follows the images available when Twitter is resolved", () => {
  const root = { openGraph: { images: "https://example.test/card.png" } };
  const og = "og:image=https://example.test/card.png";
  const twitter = "twitter:image=https://example.test/card.png";
  assert.deepEqual(social(root, undefined), [og, "twitter:card=summary_large_image", twitter]);
  assert.deepEqual(social(root, { twitter: {} }), [og, "twitter:card=summary", twitter]);
  assert.deepEqual(social(root, { twitter: { images: [] } }), [og, "twitter:card=summary"]);
  assert.deepEqual(social(root, { openGraph: null, twitter: { images: "https://example.test/tw.png" } }), [
    "twitter:card=summary_large_image", "twitter:image=https://example.test/tw.png",
  ]);
});

test("OG and Twitter image URLs use the base inherited by their owner, including when Twitter copies OG images", () => {
  const root = { metadataBase: new URL("https://example.test/root/prefix") };
  assert.deepEqual(social(root, {
    openGraph: { images: { url: "./card.png", alt: "A card" } },
    twitter: { images: "/twitter.png" },
  }), [
    "og:image:alt=A card", "og:image=https://example.test/root/prefix/card.png",
    "twitter:card=summary_large_image", "twitter:image=https://example.test/root/prefix/twitter.png",
  ]);
  assert.deepEqual(social(root, { openGraph: { images: "./card.png" } }, {
    metadataBase: new URL("https://later.test/ignored/"),
  }), [
    "og:image=https://example.test/root/prefix/card.png", "twitter:card=summary_large_image",
    "twitter:image=https://example.test/root/prefix/card.png",
  ]);
  assert.deepEqual(social(root, {
    openGraph: { images: new URL("https://other.test/exact.png") },
    twitter: { images: [] },
  }), ["og:image=https://other.test/exact.png", "twitter:card=summary"]);
});

test("clearing Twitter re-synthesizes it from OG without stale authored fields on the OG owner", () => {
  assert.deepEqual(social({
    openGraph: { title: "OG heading" }, twitter: { site: "@stale", creator: "@stale", title: "Old Twitter title", card: "player" },
  }, { twitter: null }), ["og:title=OG heading", "twitter:card=summary", "twitter:title=OG heading"]);
});

test("OG file images overlay the inherited family without replacing its authored fields", () => {
  const image = "https://example.test/file.png";
  const og = { siteName: "Almanac", type: "article", title: "Author OG", url: "https://example.test/story", images: "https://example.test/old.png" };
  assert.deepEqual(socialWithFiles([{ openGraph: og }], [undefined, { openGraph: image }]), [
    `og:image=${image}`, "og:site_name=Almanac", "og:title=Author OG", "og:type=article",
    "og:url=https://example.test/story", "twitter:card=summary_large_image", `twitter:image=${image}`, "twitter:title=Author OG",
  ]);
  assert.deepEqual(socialWithFiles([{ openGraph: og }], [{ openGraph: null }, { openGraph: image }]), [
    `og:image=${image}`, "twitter:card=summary_large_image", `twitter:image=${image}`,
  ]);
});

test("Twitter file images retain the inherited card and site", () => {
  const image = "https://example.test/file.png";
  assert.deepEqual(socialWithFiles([{ twitter: { site: "@author", card: "summary" } }], [undefined, { twitter: image }]), [
    "twitter:card=summary", `twitter:image=${image}`, "twitter:site=@author",
  ]);
});

test("a same-folder images key suppresses file images, and resolved Twitter cards survive an overlay", () => {
  const image = "https://example.test/file.png";
  const own = "https://example.test/authored.png";
  assert.deepEqual(socialWithFiles([{ openGraph: { images: own } }, { openGraph: image }]), [
    `og:image=${own}`, "twitter:card=summary_large_image", `twitter:image=${own}`,
  ]);
  assert.deepEqual(socialWithFiles([{ twitter: { site: "@author", images: [] } }, { twitter: image }]), [
    "twitter:card=summary", "twitter:site=@author",
  ]);
  assert.deepEqual(socialWithFiles([{ twitter: { site: "@author" } }, { twitter: image }]), [
    "twitter:card=summary", `twitter:image=${image}`, "twitter:site=@author",
  ]);
  assert.deepEqual(socialWithFiles([undefined, { twitter: image }]), ["twitter:card=summary_large_image", `twitter:image=${image}`]);
});
