import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveAppleWebApp } from "../src/metadata-fields.ts";

test("Apple availability and appearance are independent", () => {
  assert.equal(resolveAppleWebApp(false), null);
  assert.equal(resolveAppleWebApp(true)?.capable, true);
  assert.equal(resolveAppleWebApp(true)?.statusBarStyle, undefined);
  assert.equal(resolveAppleWebApp({})?.capable, true);
  assert.equal(resolveAppleWebApp({ capable: false })?.capable, false);
  assert.equal(resolveAppleWebApp({ capable: false })?.statusBarStyle, "default");
});

import { formatDetectionContent, robotsContent } from "../src/metadata-fields.ts";

test("metadata directive order is independent of key order", () => {
  assert.equal(robotsContent({ "max-snippet": 0, nocache: false, noimageindex: true, index: false }), "noindex, noimageindex, max-snippet:0");
  assert.equal(robotsContent({ follow: false, index: true }), "index, nofollow");
  assert.equal(robotsContent({}), "");
  assert.equal(formatDetectionContent({ url: false, telephone: true, date: false }), "date=no, url=no");
});

import { selectIcons } from "../src/metadata-fields.ts";

test("an explicit icon family displaces the entire file-convention family", () => {
  const icons = { icon: ["/file"], apple: ["/touch"] };
  assert.deepEqual(selectIcons({ icon: [], apple: ["/my-touch"] }, icons), { icon: [], apple: ["/my-touch"] });
  assert.equal(selectIcons(null, icons), icons);
});

import { specifiedFields } from "../src/metadata-fields.ts";

test("an explicit reset is not an omitted field", () => {
  assert.deepEqual(specifiedFields({ referrer: null, appleWebApp: false, title: "Leaf" }), ["appleWebApp", "referrer"]);
  assert.deepEqual(specifiedFields({}), []);
});

import { alternateUrl, openGraphUrl } from "../src/metadata-fields.ts";

test("Open Graph URL spelling: different origin, URL vs string, file, query and leaf", () => {
  const base = "https://journal.example/public/";
  const href = (input: string, slash: boolean) => openGraphUrl(input, false, base, "/notes", slash, URL);
  assert.equal(href("./entry", true), "https://journal.example/public/notes/entry/");
  assert.equal(href("/index.html", true), "https://journal.example/public/index.html");
  assert.equal(href("https://other.example/", true), "https://other.example");
  assert.equal(href("https://journal.example/", true), "https://journal.example/");
  assert.equal(href("https://journal.example/?mode=1", true), "https://journal.example/?mode=1");
  assert.equal(openGraphUrl("https://journal.example/", false, null, "/", false, URL), "https://journal.example/");
  assert.equal(openGraphUrl("https://journal.example/", true, null, "/", false, URL), "https://journal.example");
});

test("a dot segment resolves without introducing a trailing slash", () => {
  assert.equal(openGraphUrl("./", false, "https://catalog.test/", "/series/one", false, URL), "https://catalog.test/series/one");
  assert.equal(openGraphUrl("./", false, "https://catalog.test/", "/series/one", true, URL), "https://catalog.test/series/one/");
});


test("an index match's slash is not part of an alternate URL object's leaf", () => {
  const base = "https://site.test/archive";
  const href = "https://other.example.test/custom?q=1";
  assert.equal(alternateUrl(href, true, base, "/notes/", false, URL), "https://other.example.test/notes?q=1");
  assert.equal(alternateUrl(href, false, base, "/notes/", false, URL), href);
  assert.equal(alternateUrl("https://other.example.test/", true, base, "/notes/", true, URL), "https://other.example.test/notes");
  assert.equal(alternateUrl("https://site.test/", true, base, "/notes/", true, URL), "https://site.test/notes/");
});
