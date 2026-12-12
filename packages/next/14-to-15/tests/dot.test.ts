// Dot's next14-to-15-async-request fixtures (batch-6), run through migrateRequestApis.
// Each fixture's input is put at its path in a Next.js 14 app. Generated once
// from the fixtures; where the helper differs from Dot, the spec holds what it
// does today and GAPS.md says why.
import { test } from "node:test";
import assert from "node:assert/strict";
import { migrated } from "./harness.ts";

// Ported as they are: the helper's output is Dot's expected file.

test("aliased-parser (same)", async () => {
  const input = `import { cookies as getJar } from "next/headers";
const read = async () => getJar().get("theme");
`;
  assert.deepEqual(await migrated("lib/aliased-parser.js", input), { text: `import { cookies as getJar } from "next/headers";
const read = async () => (await getJar()).get("theme");
` });
});

test("already-awaiting (same)", async () => {
  const input = `import { cookies, headers, draftMode } from "next/headers";
async function pass() {
  const a = await cookies();
  const b = (await (headers())).get("x");
  return await draftMode();
}
`;
  assert.deepEqual(await migrated("lib/already-awaiting.js", input), { unchanged: true });
});

test("asi-cookie-statement (same)", async () => {
  const input = `import { cookies } from "next/headers";
async function save() {
  noSemicolon()
  cookies().set("x", "y")
}
`;
  assert.deepEqual(await migrated("lib/asi-cookie-statement.js", input), { text: `import { cookies } from "next/headers";
async function save() {
  noSemicolon()
  ;(await cookies()).set("x", "y")
}
` });
});

test("await-three-apis (same)", async () => {
  const input = `import { cookies, headers, draftMode } from "next/headers";
export async function read() {
  const session = cookies().get("session");
  const userAgent = headers().get("user-agent");
  const enabled = draftMode().isEnabled;
  return [session, userAgent, enabled];
}
`;
  assert.deepEqual(await migrated("lib/await-three-apis.js", input), { text: `import { cookies, headers, draftMode } from "next/headers";
export async function read() {
  const session = (await cookies()).get("session");
  const userAgent = (await headers()).get("user-agent");
  const enabled = (await draftMode()).isEnabled;
  return [session, userAgent, enabled];
}
` });
});

test("client-already-using-react (same)", async () => {
  const input = `"use client";
import { use as unwrap } from "react";
import { cookies } from "next/headers";
export default function Client() {
  return unwrap(cookies()).get("theme");
}
`;
  assert.deepEqual(await migrated("lib/client-already-using-react.js", input), { unchanged: true });
});

test("commerce-destructured-shadow (same)", async () => {
  const input = `import { headers } from 'next/headers';

export async function shopifyFetch({ headers, ...options }: { headers?: HeadersInit }) {
  return fetch('/api', { ...options, headers: { ...headers } });
}

export async function revalidate(): Promise<string> {
  return headers().get('x-shopify-topic') || 'unknown';
}
`;
  assert.deepEqual(await migrated("lib/commerce-destructured-shadow.ts", input), { text: `import { headers } from 'next/headers';

export async function shopifyFetch({ headers, ...options }: { headers?: HeadersInit }) {
  return fetch('/api', { ...options, headers: { ...headers } });
}

export async function revalidate(): Promise<string> {
  return (await headers()).get('x-shopify-topic') || 'unknown';
}
` });
});

test("destructured-shadow-only (same)", async () => {
  const input = `import { headers } from 'next/headers';

export async function shopifyFetch({ headers, ...options }: { headers?: HeadersInit }) {
  return fetch('/api', { ...options, headers: { ...headers } });
}

`;
  assert.deepEqual(await migrated("lib/destructured-shadow-only.ts", input), { unchanged: true });
});

test("namespace-import (same)", async () => {
  const input = `import * as requestData from "next/headers";
async function readHeader() {
  return requestData.headers().get("x-key");
}
`;
  assert.deepEqual(await migrated("lib/namespace-import.js", input), { text: `import * as requestData from "next/headers";
async function readHeader() {
  return (await requestData.headers()).get("x-key");
}
` });
});

test("unbraced-condition (same)", async () => {
  const input = `import {cookies} from "next/headers";
async function set(flag) {
  if (flag) cookies().set("a", "b");
}
`;
  assert.deepEqual(await migrated("lib/unbraced-condition.js", input), { text: `import {cookies} from "next/headers";
async function set(flag) {
  if (flag) (await cookies()).set("a", "b");
}
` });
});

test("unrelated (same)", async () => {
  const input = `import { cookies } from "./request";
export async function other() {
  return cookies().get('x');
}
`;
  assert.deepEqual(await migrated("lib/unrelated.js", input), { unchanged: true });
});

test("client-resolved-props (same)", async () => {
  const input = `"use client";
import { use } from "react";
export default function Page({params}: {params: Promise<{slug: string}>}) {
  return <span>{use(params).slug}</span>;
}
`;
  assert.deepEqual(await migrated("app/[slug]/page.tsx", input), { unchanged: true });
});

test("modern-props (same)", async () => {
  const input = `export default async function Page({params}: {params: Promise<{slug: string}>}) {
  const slug = (await params).slug;
  return <span>{slug}</span>;
}
`;
  assert.deepEqual(await migrated("app/[slug]/page.tsx", input), { unchanged: true });
});

test("pages-router-untouched (same)", async () => {
  const input = `export default function Page({params}: {params: {slug: string}}) {
  return <span>{params.slug}</span>;
}
`;
  assert.deepEqual(await migrated("pages/page.tsx", input), { unchanged: true });
});

test("route-context (same)", async () => {
  const input = `import { cookies } from "next/headers";
export function GET(request: Request, context: {params: { id: string }}) {
  return new Response(context.params.id + cookies().get("token")?.value);
}
`;
  assert.deepEqual(await migrated("app/api/[id]/route.ts", input), { text: `import { cookies } from "next/headers";
export async function GET(request: Request, context: {params: Promise<{ id: string }>}) {
  return new Response((await context.params).id + (await cookies()).get("token")?.value);
}
` });
});

test("page-props (same)", async () => {
  const input = `import { headers } from 'next/headers';
export default function Page({ params, searchParams }: {
  params: { slug: string };
  searchParams: Record<string, string>;
}) {
  const host = headers().get('host');
  return <a href={\`\${host}/\${params.slug}\`}>{searchParams.filter}</a>;
}
`;
  assert.deepEqual(await migrated("app/blog/[slug]/page.tsx", input), { text: `import { headers } from 'next/headers';
export default async function Page({ params: nextParams, searchParams: nextSearchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string>>;
}) {
  const params = await nextParams;
  const searchParams = await nextSearchParams;
  const host = (await headers()).get('host');
  return <a href={\`\${host}/\${params.slug}\`}>{searchParams.filter}</a>;
}
` });
});

test("metadata-and-async-route (same)", async () => {
  const input = `type Props = { params: { slug: string }; searchParams: Record<string, string> };
export const generateMetadata = async ({params: p}: Props) => {
  return { title: p.slug };
};
export default async function Page(props: Props) {
  return <p>{props.params.slug} {props.searchParams.filter}</p>;
}
`;
  assert.deepEqual(await migrated("app/[slug]/page.tsx", input), { text: `type Props = { params: { slug: string }; searchParams: Record<string, string> };
export const generateMetadata = async ({params: nextParams}: Omit<Props, "params" | "searchParams"> & { params: Promise<Props["params"]>; searchParams: Promise<Props["searchParams"]> }) => {
  const p = await nextParams;
  return { title: p.slug };
};
export default async function Page(props: Omit<Props, "params" | "searchParams"> & { params: Promise<Props["params"]>; searchParams: Promise<Props["searchParams"]> }) {
  return <p>{(await props.params).slug} {(await props.searchParams).filter}</p>;
}
` });
});

test("layout-local-interface (same)", async () => {
  const input = `import type { ReactNode } from "react";
interface LayoutArgs {
  children: ReactNode;
  params: { lang: string };
}
export default function Layout({ params: route, children }: LayoutArgs) {
  return <section lang={route.lang}>{children}</section>;
}
`;
  assert.deepEqual(await migrated("src/app/[lang]/layout.tsx", input), { text: `import type { ReactNode } from "react";
interface LayoutArgs {
  children: ReactNode;
  params: { lang: string };
}
export default async function Layout({ params: nextParams, children }: Omit<LayoutArgs, "params"> & { params: Promise<LayoutArgs["params"]> }) {
  const route = await nextParams;
  return <section lang={route.lang}>{children}</section>;
}
` });
});

test("aliased-route-handler (same)", async () => {
  const input = `type Context = { params: { id: string } };
export const POST = async (request: Request, { params: p }: Context) => {
  return new Response(p.id);
};
`;
  assert.deepEqual(await migrated("app/api/[id]/route.ts", input), { text: `type Context = { params: { id: string } };
export const POST = async (request: Request, { params: nextParams }: Omit<Context, "params"> & { params: Promise<Context["params"]> }) => {
  const p = await nextParams;
  return new Response(p.id);
};
` });
});

test("optional-search-params (same)", async () => {
  const input = `interface Props {
  readonly searchParams?: Record<string, string>;
}
export default async function Page({searchParams}: Props) {
  return <p>{searchParams?.filter}</p>;
}
`;
  assert.deepEqual(await migrated("app/page.tsx", input), { text: `interface Props {
  readonly searchParams?: Record<string, string>;
}
export default async function Page({searchParams: nextSearchParams}: Omit<Props, "searchParams"> & { readonly searchParams?: Promise<Props["searchParams"]> }) {
  const searchParams = await nextSearchParams;
  return <p>{searchParams?.filter}</p>;
}
` });
});

test("unused-typed-props (same)", async () => {
  const input = `export default function Page(props: {params: {slug: string}; searchParams: Record<string, string>; title: string}) {
  return <p>{props.title}</p>;
}
`;
  assert.deepEqual(await migrated("app/page.tsx", input), { text: `export default function Page(props: {params: Promise<{slug: string}>; searchParams: Promise<Record<string, string>>; title: string}) {
  return <p>{props.title}</p>;
}
` });
});

test("helper-with-params (same)", async () => {
  const input = `function titleFor(params: { slug: string }) {
  return params.slug;
}

export default function Page({ params }: { params: { slug: string } }) {
  return <h1>{titleFor(params)}</h1>;
}
`;
  assert.deepEqual(await migrated("app/[slug]/page.tsx", input), { text: `function titleFor(params: { slug: string }) {
  return params.slug;
}

export default async function Page({ params: nextParams }: { params: Promise<{ slug: string }> }) {
  const params = await nextParams;
  return <h1>{titleFor(params)}</h1>;
}
` });
});

// The helper awaits the read; Dot leaves the file with a TODO, because a local call passes plain props (GAPS.md).

test("async-local-call (awaits)", async () => {
  const input = `export default async function Page({params}: {params: {id: string}}) {
  return <p>{params.id}</p>;
}
const preview = () => Page({ params: { id: "preview" } });
`;
  assert.deepEqual(await migrated("app/page.tsx", input), { text: `export default async function Page({params}: {params: {id: string}}) {
  return <p>{(await params).id}</p>;
}
const preview = () => Page({ params: { id: "preview" } });
` });
});

test("local-call-contract (awaits)", async () => {
  const input = `export default function Page({params}: {params: {id: string}}) {
  return <p>{params.id}</p>;
}
const preview = () => Page({ params: { id: "preview" } });
`;
  assert.deepEqual(await migrated("app/[id]/page.tsx", input), { text: `export default async function Page({params}: {params: {id: string}}) {
  return <p>{(await params).id}</p>;
}
const preview = () => Page({ params: { id: "preview" } });
` });
});

test("expression-body-review (awaits)", async () => {
  const input = `export default ({params}: {params: {slug: string}}) => <span>{params.slug}</span>;
`;
  assert.deepEqual(await migrated("app/[slug]/page.tsx", input), { text: `export default async ({params}: {params: Promise<{slug: string}>}) => <span>{(await params).slug}</span>;
` });
});

// Left for you: the helper throws with file:line and the workflow lists it, and requestApiTodo writes Dot's TODO comment in the file.

test("async-bounds (same, left)", async () => {
  const input = `import { headers } from "next/headers";
async function load() {
  return [1].map(() => headers().get("host"));
}
`;
  const out = await migrated("lib/async-bounds.js", input);
  assert.ok("left" in out && out.left!.includes("doesn't call itself"), JSON.stringify(out));
  assert.equal(out.text, `/* TODO(next15-async-request): Review unresolved async request API usage; unwrap with await in a Server Component or async handler. */
import { headers } from "next/headers";
async function load() {
  return [1].map(() => headers().get("host"));
}
`);
});

test("client-synchronous (same, left)", async () => {
  const input = `// preserve this directive
"use client";
import { cookies } from "next/headers";
export default function Client() {
  return cookies().get("theme");
}
`;
  const out = await migrated("lib/client-synchronous.js", input);
  assert.ok("left" in out && out.left!.includes("in a client component can't be awaited"), JSON.stringify(out));
  assert.equal(out.text, `// preserve this directive
"use client";
/* TODO(next15-async-request): Client Component boundary; keep it synchronous and review async request API/props (React.use or server-owned access). */
import { cookies } from "next/headers";
export default function Client() {
  return cookies().get("theme");
}
`);
});

test("sync-helper-todo (same, left)", async () => {
  const input = `import { headers } from 'next/headers';

function getTopic() {
  return headers().get('x-shopify-topic');
}

export async function ServerComponent() {
  return getTopic();
}
`;
  const out = await migrated("lib/sync-helper-todo.ts", input);
  assert.ok("left" in out && out.left!.includes("doesn't call itself"), JSON.stringify(out));
  assert.equal(out.text, `/* TODO(next15-async-request): Sync request helper; make it async and await its callers, or resolve the request value in the server caller and pass it in. */
import { headers } from 'next/headers';

function getTopic() {
  return headers().get('x-shopify-topic');
}

export async function ServerComponent() {
  return getTopic();
}
`);
});

test("client-entry-props (same, left)", async () => {
  const input = `"use client";
export default function Page({params}: {params: {slug: string}}) {
  return <span>{params.slug}</span>;
}
`;
  const out = await migrated("app/[slug]/page.tsx", input);
  assert.ok("left" in out && out.left!.includes("in a client component can't be awaited"), JSON.stringify(out));
  assert.equal(out.text, `"use client";
/* TODO(next15-async-request): Client Component boundary; keep it synchronous and review async request API/props (React.use or server-owned access). */
export default function Page({params}: {params: {slug: string}}) {
  return <span>{params.slug}</span>;
}
`);
});

// Unchanged: the helper doesn't touch the file where Dot does (GAPS.md).

test("async-helper-input (unchanged)", async () => {
  const input = `import { cookies, headers } from 'next/headers';

function getTopic(h: Pick<Headers, 'get'>, jar: { get(key: string): { value: string } | undefined }) {
  return h.get('x-shopify-topic') ?? jar.get('topic')?.value;
}

export async function ServerComponent() {
  return getTopic(headers(), cookies());
}
`;
  assert.deepEqual(await migrated("lib/async-helper-input.ts", input), { unchanged: true });
});

test("commonjs-review (unchanged)", async () => {
  const input = `const { headers } = require("next/headers");
async function read() {
  return headers().get("host");
}
`;
  assert.deepEqual(await migrated("lib/commonjs-review.js", input), { unchanged: true });
});

test("shadowing (unchanged)", async () => {
  const input = `import { cookies } from "next/headers";
async function doNotChange(cookies) {
  return cookies().get("theme");
}
`;
  assert.deepEqual(await migrated("lib/shadowing.js", input), { unchanged: true });
});

test("typed-helper-todo (unchanged)", async () => {
  const input = `import { headers } from 'next/headers';

function getTopic(h: ReturnType<typeof headers>) {
  return h.get('x-shopify-topic');
}

export async function ServerComponent() {
  return getTopic(headers());
}
`;
  assert.deepEqual(await migrated("lib/typed-helper-todo.ts", input), { unchanged: true });
});

