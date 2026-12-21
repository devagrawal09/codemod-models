// Parallel route slots and the intercepting routes inside them: what the plan carries, what the routes emit for
// it, and every shape it leaves out, each with its flag. The behavior itself is tests/tools/parallel-slots-parity.mjs,
// in a browser on Next.js and on the migrated app.
import assert from "node:assert/strict";
import { test } from "node:test";

import { migrate, outputOf, runFixture } from "./harness.ts";
// @ts-expect-error a plain .mjs module, shared with the browser test
import { slotFixture } from "./tools/parallel-slots-fixture.mjs";

const fixture = slotFixture() as Record<string, string>;
const DEFAULT = "export default function Default() { return null; }\n";
const CLIENT_LAYOUT = (slot: string) => `"use client";
export default function Layout({ children, ${slot} }: { children: React.ReactNode; ${slot}: React.ReactNode }) {
  return <div>{children}{${slot}}</div>;
}
`;
const page = (text: string) => `export default function Page() { return <p>${text}</p>; }\n`;

/** A slot `@modal` beside a client layout in `app/shop`, with `inside` in the slot's folder. */
const shop = (inside: Record<string, string>, rest: Record<string, string> = {}) => ({
  "app/shop/layout.tsx": CLIENT_LAYOUT("modal"),
  "app/shop/page.tsx": page("Shop"),
  "app/shop/@modal/default.tsx": DEFAULT,
  ...Object.fromEntries(Object.entries(inside).map(([file, text]) => [`app/shop/@modal/${file}`, text])),
  ...rest,
});

const slotFlags = (flagged: { file: string; why: string }[]) =>
  flagged.filter(({ why }) => /parallel route slot|intercepting route/.test(why));

async function migrated(files: Record<string, string>) {
  const run = await runFixture(files);
  assert.equal(run.status, "succeeded", run.steps.find((step) => step.error)?.error ?? run.error);
  const output = run.output as { flagged: { file: string; why: string }[]; report: { issues: { id: string; severity: string; locations: { file: string }[]; options: { kind: string; what: string }[] }[] } };
  return { out: run.changes as Record<string, string | null>, flagged: output.flagged, issues: output.report.issues };
}

test("the slot fixture moves whole: each layout's route gets its slots' pages and an outlet for each, with nothing flagged", async () => {
  const { out, flagged } = await migrated(fixture);
  assert.deepEqual(slotFlags(flagged), []);

  const shopSlots = out["src/routes/_shop/-slots.tsx"]!;
  // The intercepting route: the URL it intercepts, and the folder its `(.)` folder is in (the app's root).
  assert.match(shopSlots, /path: \["items",\["param","id"\]\],\s+params: \[\["id","param",1\]\],\s+from: \[\],\s+load:/);
  // The slot's own catch-all comes after it and has no `from`.
  assert.match(shopSlots, /path: \[\["splat","rest"\]\],\s+params: \[\["rest","splat",0\]\],\s+load:/);
  // A default that only returns null needs no code; one that renders is a view of its own.
  assert.match(shopSlots, /"modal": \{[^]*?fallback: null,/);
  assert.match(shopSlots, /"drawer": \{[^]*?fallback: \{ load: /);
  // The slot's client layout and loading file frame its page, the loading inside the layout.
  assert.match(shopSlots, /path: \["compose"\],\s+params: \[\],\s+search: true,\s+load: [^\n]+\s+layouts: \[Layout\d+\],\s+pending: Pending\d+,\s+layoutsOutsidePending: 1,/);
  // A Server Component page is rendered by a server function with the deferred outcome, like a page route's.
  assert.match(shopSlots, /recoverRouteWork\(async \(\) => \{\s+const page = await settle\(Page\d+\(/);
  assert.ok(!shopSlots.includes("createFileRoute"), "a slot's pages are not routes");

  // The server layout's composite takes each slot as a function prop, and its route passes the outlets.
  const shopRoute = out["src/routes/_shop/route.tsx"]!;
  assert.match(shopRoute, /"drawer": props\["drawer"\]\(\)/);
  assert.match(shopRoute, /"modal": props\["modal"\]\(\)/);
  assert.match(shopRoute, /<SlotOutlet slot=\{slots\["modal"\]\} route="\/_shop" name="modal" \/>/);
  assert.match(shopRoute, /<CompositeComponent \{\.\.\.slotOutlets\} src=/);
  assert.match(shopRoute, /const nextToStartSlots = startSlots\(slots, location\);/);
  // Its guard still runs it with nothing in its slots.
  assert.match(shopRoute, /staleTime: Infinity/);

  // `(..)` beside a client layout: from /items, the URL one segment up.
  const itemsSlots = out["src/routes/_shop/items/-slots.tsx"]!;
  assert.match(itemsSlots, /path: \["notes",\["param","id"\]\],\s+params: \[\["id","param",1\]\],\s+from: \["items"\],\s+component: Page\d+,/);
  const itemsRoute = out["src/routes/_shop/items/route.tsx"]!;
  assert.match(itemsRoute, /"panel": <SlotOutlet slot=\{slots\["panel"\]\} route="\/_shop\/items" name="panel" \/>/);
  assert.match(itemsRoute, /loader: \(\{ location \}\) => \(\{ nextToStartSlots: startSlots\(slots, location\) \}\)/);

  // The root layout's own slot.
  assert.match(out["src/routes/-slots.tsx"]!, /"toast": \{[^]*?path: \["items"\]/);
  assert.match(out["src/routes/__root.tsx"]!, /RootLayout\(\{ children: props\.children, "toast": props\["toast"\]\(\) \}\)/);
  assert.match(out["src/routes/__root.tsx"]!, /<CompositeComponent \{\.\.\.slotOutlets\} src=/);

  // The marker lists each slot module as created, like the route beside it: only listed files are owned by the
  // migration and given to the app's formatter (an unlisted one failed a strict app's format check).
  const marker = JSON.parse(out["src/start/migration.json"]!) as { created: string[]; changed: string[] };
  for (const file of ["src/routes/-slots.tsx", "src/routes/_shop/-slots.tsx", "src/routes/_shop/items/-slots.tsx"])
    assert.ok(marker.created.includes(file), `${file} is in the marker`);
  // And so is every other file the run wrote, but the marker itself.
  const listed = new Set([...marker.created, ...marker.changed]);
  assert.deepEqual(Object.keys(out).filter((file) => out[file] !== null && !listed.has(file)), ["src/start/migration.json"]);

  // No slot file became a route.
  assert.deepEqual(Object.keys(out).filter((file) => file.startsWith("src/routes/") && /@|\(\.+\)/.test(file)), []);
});

test("a link or router.push to a URL an intercepting route serves keeps the stand-in, which asks the slot; other links go native", async () => {
  const { out } = await migrated(fixture);
  const list = out["components/list.tsx"]!;
  assert.match(list, /<NextLink id="open-1" href="\/items\/1"/);
  assert.match(list, /<NextLink id="open-note" href="\/notes\/7"/);
  assert.match(list, /<Link id="open-compose" to="\/compose"/);
  // Without the slots the same links are the router's own: the control for the line above.
  const plain = Object.fromEntries(Object.entries(fixture).filter(([file]) => !file.includes("/@")));
  const control = await migrated(plain);
  assert.match(control.out["components/list.tsx"]!, /<Link id="open-1" to="\/items\/\$id" params=\{\{ id: "1" \}\}/);
});

test("every interception depth resolves to the URL it intercepts and the folder it intercepts from", async () => {
  const { out, flagged } = await migrated({
    ...fixture,
    "app/a/b/layout.tsx": CLIENT_LAYOUT("m"),
    "app/a/b/page.tsx": page("B"),
    "app/a/b/@m/default.tsx": DEFAULT,
    "app/a/b/@m/(.)same/page.tsx": page("same"),
    "app/a/b/@m/(..)up/[id]/page.tsx": page("up"),
    "app/a/b/@m/(..)(..)two/page.tsx": page("two"),
    "app/a/b/@m/(...)top/[...all]/page.tsx": page("top"),
    "app/a/(group)/c/layout.tsx": CLIENT_LAYOUT("m"),
    "app/a/(group)/c/page.tsx": page("C"),
    "app/a/(group)/c/@m/default.tsx": DEFAULT,
    // A route group is not a URL segment: `(..)` from /a/c is /a.
    "app/a/(group)/c/@m/(..)d/page.tsx": page("d"),
  });
  assert.deepEqual(slotFlags(flagged), []);
  const table = out["src/routes/a/b/-slots.tsx"]!.replace(/\s+/g, " ");
  assert.ok(table.includes(`path: ["a","b","same"], params: [], from: ["a","b"],`), table);
  assert.ok(table.includes(`path: ["a","up",["param","id"]], params: [["id","param",2]], from: ["a","b"],`), table);
  assert.ok(table.includes(`path: ["two"], params: [], from: ["a","b"],`), table);
  assert.ok(table.includes(`path: ["top",["splat","all"]], params: [["all","splat",1]], from: ["a","b"],`), table);
  const grouped = Object.entries(out).find(([file]) => /src\/routes\/a\/.*c\/-slots\.tsx$/.test(file))?.[1]?.replace(/\s+/g, " ");
  assert.ok(grouped?.includes(`path: ["a","d"], params: [], from: ["a","c"],`), grouped ?? "no slot table for app/a/(group)/c");
});

// Negative controls: one fact changed from a slot that is carried. Each leaves the slot out whole (the layout
// gets null, no table is written) and says so with the file and what to do.
const leftOut: [name: string, files: Record<string, string>, flag: RegExp, file: string][] = [
  ["an error file", shop({ "error.tsx": `"use client";\nexport default function E() { return null; }\n` }),
    /parallel route slot @modal isn't migrated \(2 files\): app\/shop\/@modal\/error\.tsx is an error file, and inside a slot only pages, default, loading and Client Component layouts are carried\. Its layout gets null for it, so what the slot rendered is missing from the page\. Remove or move that file and run the migration again/,
    "app/shop/@modal/error.tsx"],
  ["a not-found file", shop({ "not-found.tsx": page("Missing") }), /app\/shop\/@modal\/not-found\.tsx is a not-found file/, "app/shop/@modal/not-found.tsx"],
  ["a template", shop({ "template.tsx": `export default function T({ children }: { children: React.ReactNode }) { return children; }\n` }), /is a template file/, "app/shop/@modal/template.tsx"],
  ["a route handler", shop({ "api/route.ts": `export function GET() { return new Response("ok"); }\n` }), /is a route file/, "app/shop/@modal/api/route.ts"],
  ["a Server Component layout", shop({ "layout.tsx": `export default function L({ children }: { children: React.ReactNode }) { return <div>{children}</div>; }\n`, "(.)item/page.tsx": page("Item") }),
    /parallel route slot @modal isn't migrated \(3 files\): app\/shop\/@modal\/layout\.tsx is a Server Component layout inside the slot, and only Client Component layouts \("use client"\) are carried there\. .* Make it a Client Component/,
    "app/shop/@modal/layout.tsx"],
  ["a slot inside the slot", shop({ "@inner/default.tsx": DEFAULT }), /app\/shop\/@modal\/@inner\/default\.tsx is in a slot inside the slot/, "app/shop/@modal/@inner/default.tsx"],
  ["a default below the slot's folder", shop({ "deep/default.tsx": DEFAULT, "deep/page.tsx": page("Deep") }), /is a default file below the slot's own folder/, "app/shop/@modal/deep/default.tsx"],
  ["two interception markers", shop({ "(.)a/(.)b/page.tsx": page("AB") }), /has two interception markers in its path/, "app/shop/@modal/(.)a/(.)b/page.tsx"],
];

for (const [name, files, flag, file] of leftOut) {
  test(`a slot with ${name} is left out whole and flagged with what to do`, async () => {
    const { out, flagged } = await migrated({ ...fixture, ...files });
    const found = slotFlags(flagged).filter(({ why }) => why.includes("@modal isn't migrated"));
    assert.equal(found.length, 1, JSON.stringify(slotFlags(flagged)));
    assert.equal(found[0]!.file, file);
    assert.match(found[0]!.why, flag);
    assert.equal(out["src/routes/shop/-slots.tsx"], undefined, "no table for a slot that is left out");
    assert.match(out["src/routes/shop/route.tsx"]!, /"modal": null/);
    assert.ok(!out["src/routes/shop/route.tsx"]!.includes("SlotOutlet"));
    // The slots beside it that are carried still are.
    assert.ok(out["src/routes/_shop/-slots.tsx"]);
  });
}

test("a slot no layout takes is left out, and the intercepting route in it is flagged with the URL it left alone", async () => {
  const intercepted = "app/feed/@modal/(..)photo/[id]/page.tsx";
  const { out, flagged, issues } = await migrated({
    ...fixture,
    "app/feed/page.tsx": `import Link from "next/link";\nexport default function Feed() { return <Link href="/photo/42">Open photo</Link>; }\n`,
    "app/feed/@modal/default.tsx": DEFAULT,
    [intercepted]: page("Modal"),
    "app/photo/[id]/page.tsx": page("Photo"),
  });
  const flags = slotFlags(flagged);
  assert.ok(flags.some(({ file, why }) => file === intercepted &&
    /parallel route slot @modal isn't migrated \(2 files\): no layout file in app\/feed takes it as a prop\. .* Add a layout there that renders the modal prop and run the migration again, or render what it showed from a page or layout yourself/.test(why)), JSON.stringify(flags));
  assert.ok(flags.some(({ file, why }) => file === intercepted &&
    why === "intercepting route for /photo/[id] isn't migrated, because its slot @modal isn't: links to /photo/[id] open that URL's own page"), JSON.stringify(flags));
  // Nothing asks a slot for that URL, so the link is the router's own.
  assert.match(out["app/feed/page.tsx"]!, /to="\/photo\/\$id" params=\{\{ id: "42" \}\}/);
  // The report has an issue of its own for each, changes-behavior, whose app option says what to do.
  for (const [id, what] of [["parallel-slot-skipped", /The layout gets null for this slot.*Give the slot a shape the workflow carries and run it again/], ["intercepting-route-skipped", /Links to the intercepted URL open that URL's own page.*move it there and run the workflow again/]] as const) {
    const issue = issues.find((entry) => entry.id === id);
    assert.ok(issue, `${id}: ${issues.map((entry) => entry.id).join(", ")}`);
    assert.equal(issue.severity, "changes-behavior");
    assert.deepEqual(issue.locations.map((location) => location.file), [intercepted]);
    assert.ok(issue.options.some((option) => option.kind === "app" && what.test(option.what)), JSON.stringify(issue.options));
  }
  // The carried fixture alone has neither: the control.
  const control = await migrated(fixture);
  assert.deepEqual(control.issues.filter((entry) => /slot|intercept/.test(entry.id)), []);
});

test("an intercepting route outside a slot is flagged with where to move it", async () => {
  const file = "app/feed/(..)photo/[id]/page.tsx";
  const flagged = slotFlags((await outputOf({
    "app/feed/page.tsx": page("Feed"),
    [file]: page("Photo over the feed"),
    "app/photo/[id]/page.tsx": page("Photo"),
  })).flagged);
  assert.deepEqual(flagged.map((flag) => flag.file), [file]);
  assert.match(flagged[0]!.why, /^intercepting route for \/photo\/\[id\] isn't migrated: it isn't inside a parallel route slot \(an @folder\), so no layout renders it beside the page\. Links to \/photo\/\[id\] open that URL's own page\. Move it into a slot a layout takes as a prop \(@modal\/\(\.\.\)photo\/\[id\]\) and run the migration again, or open it from a page or layout yourself$/);
});

test("a carried slot is flagged for what it still does differently: no default, a URL only the slot serves, a slot page's metadata", async () => {
  const { out, flagged, issues } = await migrated({
    "package.json": fixture["package.json"]!,
    "app/layout.tsx": `export default function RootLayout({ children }: { children: React.ReactNode }) { return <html><body>{children}</body></html>; }\n`,
    "app/page.tsx": page("Home"),
    "app/shop/layout.tsx": CLIENT_LAYOUT("modal"),
    "app/shop/page.tsx": page("Shop"),
    "app/shop/@modal/login/page.tsx": page("Login, only in the slot"),
    "app/shop/@modal/page.tsx": `export const metadata = { title: "From the slot" };\nexport default function Page() { return null; }\n`,
  });
  const flags = slotFlags(flagged);
  assert.equal(flags.length, 3, JSON.stringify(flags));
  assert.ok(flags.some(({ file, why }) => file === "app/shop/layout.tsx" &&
    why === "parallel route slot @modal has no default file: Next.js answers a load of a URL the slot doesn't serve with a 404. Migrated, the slot renders nothing there and the page shows"), JSON.stringify(flags));
  assert.ok(flags.some(({ file, why }) => file === "app/shop/@modal/login/page.tsx" &&
    /^parallel route slot @modal has a page at \/shop\/login, where the app has no page of its own: .* Migrated, that URL is the 404 either way: add a page at \/shop\/login, or make this an intercepting route of a URL that has one$/.test(why)), JSON.stringify(flags));
  assert.ok(flags.some(({ file, why }) => file === "app/shop/@modal/page.tsx" &&
    /^parallel route slot @modal: this page's metadata isn't applied\./.test(why)), JSON.stringify(flags));
  // It is carried all the same.
  assert.match(out["src/routes/shop/-slots.tsx"]!, /path: \["shop","login"\]/);
  const issue = issues.find((entry) => entry.id === "parallel-slot-difference");
  assert.equal(issue?.severity, "review");
  assert.equal(issue?.locations.length, 3);
});

test("a layout that takes no props renders no slot: nothing is written for it", async () => {
  const out = await migrate({
    "app/shop/layout.tsx": `"use client";\nexport default function Layout() { return <p>No children, no slots</p>; }\n`,
    "app/shop/page.tsx": page("Shop"),
    "app/shop/@modal/default.tsx": DEFAULT,
    "app/shop/@modal/(.)item/page.tsx": page("Item"),
    "app/shop/item/page.tsx": page("Item, full"),
  });
  assert.equal(out["src/routes/shop/-slots.tsx"], undefined);
  assert.ok(!out["src/routes/shop/route.tsx"]!.includes("SlotOutlet"));
});
