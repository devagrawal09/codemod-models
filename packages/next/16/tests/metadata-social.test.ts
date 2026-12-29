import assert from "node:assert/strict";
import { test } from "node:test";
import { inheritedSocialImageUrl, resolveSocialDefaults } from "../src/metadata-fields.ts";

const page = { title: "Notes | Almanac", description: "Field notes" };

test("social defaults apply to existing families, not to every page", () => {
  assert.deepEqual(resolveSocialDefaults(page, null, undefined), { openGraph: undefined, twitter: undefined });
  const emptyOg = resolveSocialDefaults(page, {}, undefined);
  assert.deepEqual(emptyOg.openGraph, { ...page, images: undefined });
  assert.deepEqual(emptyOg.twitter, { ...page, images: undefined, card: "summary" });
  assert.deepEqual(resolveSocialDefaults(page, null, {}).twitter, emptyOg.twitter);
});

test("authored fields beat page defaults; an authored Twitter card is inferred before OG image inheritance", () => {
  const og = { title: "OG heading", description: "OG summary", images: ["og.png"] };
  const synthetic = resolveSocialDefaults(page, og, undefined);
  assert.deepEqual(synthetic.twitter, { ...og, card: "summary_large_image" });
  assert.deepEqual(resolveSocialDefaults(page, og, {}).twitter, { ...og, card: "summary" });
  assert.deepEqual(resolveSocialDefaults(page, og, { card: "summary", title: "Twitter heading", images: [] }).twitter,
    { title: "Twitter heading", description: og.description, images: [], card: "summary" });
  assert.deepEqual(resolveSocialDefaults(page, og, { description: "Twitter summary", images: ["twitter.png"] }).twitter,
    { title: og.title, description: "Twitter summary", images: ["twitter.png"], card: "summary_large_image" });
});

test("relative social images join the inherited base, not the leaf route or just the origin", () => {
  const base = "https://example.test/root/prefix";
  assert.equal(inheritedSocialImageUrl("./child.png", base, URL), `${base}/child.png`);
  assert.equal(inheritedSocialImageUrl("/child.png", base, URL), `${base}/child.png`);
  assert.equal(inheritedSocialImageUrl("../child.png", base, URL), "https://example.test/root/child.png");
  assert.equal(inheritedSocialImageUrl("https://other.test/child.png", base, URL), "https://other.test/child.png");
});
