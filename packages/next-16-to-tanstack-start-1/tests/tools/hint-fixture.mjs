// The page-hint fixture: a Next.js 16 app with a public page, a page behind a proxy.ts path rule
// (/admin), one behind its layout's guard (/guarded), one behind its own guard (/self), a public catch-all
// (/docs/[...slug]), a server action module both /public and /admin import, and inline actions. Every
// action appends to effects.log, so a test can tell whether it ran. Used by tests/built-apps.test.ts and
// by the battle harness that compares it with Next.js.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const HINT_FIXTURE = {
  "package.json": JSON.stringify({
    name: "hint-fixture", private: true, type: "module",
    scripts: { build: "next build --webpack", start: "next start" },
    dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" },
    devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^22.0.0" },
  }, null, 2),
  "next.config.ts": `export default {};\n`,
  "tsconfig.json": JSON.stringify({
    compilerOptions: { target: "ES2022", lib: ["dom", "dom.iterable", "esnext"], strict: true, module: "esnext", moduleResolution: "bundler", jsx: "preserve", noEmit: true, esModuleInterop: true, skipLibCheck: true, isolatedModules: true, resolveJsonModule: true, incremental: true, plugins: [{ name: "next" }] },
    include: ["next-env.d.ts", "**/*.ts", "**/*.tsx"], exclude: ["node_modules"],
  }, null, 2),
  // Every page gets x-pathname (the return path a layout guard reads, as codemod-app does); /admin also
  // needs a session cookie: a path-matched auth rule.
  "proxy.ts": `import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname + request.nextUrl.search;
  if (request.nextUrl.pathname.startsWith("/admin") && !request.cookies.get("session")) {
    const login = new URL("/login", request.url);
    login.searchParams.set("redirect", path);
    return NextResponse.redirect(login);
  }
  const headers = new Headers(request.headers);
  headers.set("x-pathname", path);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
`,
  "app/layout.tsx": `export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
`,
  "app/page.tsx": `import Link from "next/link";
export default function Home() {
  return <main><h1>Home</h1><Link href="/public">public</Link></main>;
}
`,
  "app/login/page.tsx": `export default async function Login({ searchParams }: { searchParams: Promise<{ redirect?: string }> }) {
  const { redirect } = await searchParams;
  return <p id="login">Login page, redirect={redirect ?? ""}</p>;
}
`,
  "app/effects.ts": `import { appendFileSync } from "node:fs";
import { join } from "node:path";
export function effect(what: string) {
  appendFileSync(join(process.cwd(), "effects.log"), what + "\\n");
}
`,
  "app/shared-actions.ts": `"use server";
import { effect } from "./effects";
export async function sharedAction(from: string) {
  effect("shared " + from);
  return "SHARED-SECRET";
}
`,
  "app/shared-button.tsx": `"use client";
import { useState } from "react";
import { sharedAction } from "./shared-actions";
export function SharedButton({ from }: { from: string }) {
  const [out, setOut] = useState("");
  return <><button id="shared" onClick={() => sharedAction(from).then(setOut)}>shared</button><output id="shared-out">{out}</output></>;
}
`,
  "app/inline-button.tsx": `"use client";
import { useState } from "react";
export function InlineButton({ action }: { action: () => Promise<string> }) {
  const [out, setOut] = useState("");
  return <><button id="inline" onClick={() => action().then(setOut)}>inline</button><output id="inline-out">{out}</output></>;
}
`,
  "app/public/page.tsx": `import Link from "next/link";
import { SharedButton } from "../shared-button";
export default function Public() {
  return (
    <main>
      <h1 id="public">Public</h1>
      <Link id="to-admin" href="/admin">admin</Link> <Link id="to-guarded" href="/guarded">guarded</Link> <Link id="to-self" href="/self">self</Link>
      <SharedButton from="public" />
    </main>
  );
}
`,
  // (i) protected by proxy.ts's path rule only.
  "app/admin/page.tsx": `import { effect } from "../effects";
import { InlineButton } from "../inline-button";
import { SharedButton } from "../shared-button";
export default function Admin() {
  async function adminInline() {
    "use server";
    effect("inline admin");
    return "INLINE-SECRET-ADMIN";
  }
  return <main><p id="secret">SECRET-ADMIN</p><SharedButton from="admin" /><InlineButton action={adminInline} /></main>;
}
`,
  // (ii) protected by its layout's guard, which sends the user back to the page they asked for.
  "app/guarded/layout.tsx": `import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
export default async function GuardedLayout({ children }: { children: React.ReactNode }) {
  if (!(await cookies()).get("session")) redirect("/login?redirect=" + encodeURIComponent((await headers()).get("x-pathname") ?? "/guarded"));
  return <section>{children}</section>;
}
`,
  "app/guarded/page.tsx": `export default function Guarded() {
  return <p id="secret">SECRET-LAYOUT</p>;
}
`,
  // (iii) protected by a guard in the page itself, with an inline action.
  "app/self/page.tsx": `import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { effect } from "../effects";
import { InlineButton } from "../inline-button";
export default async function Self() {
  if (!(await cookies()).get("session")) redirect("/login?redirect=/self");
  async function selfInline() {
    "use server";
    effect("inline self");
    return "INLINE-SECRET-SELF";
  }
  return <main><p id="secret">SECRET-PAGE</p><InlineButton action={selfInline} /></main>;
}
`,
  // A public catch-all page, for crafted catch-all params, and a named-param page that overlaps it
  // (/docs/intro is [slug]'s, as Next.js and TanStack's router both rank it). Each shows, as one string
  // (one Flight text), the x-pathname proxy.ts gave it: the URL the checks ran for.
  "app/docs/[...slug]/page.tsx": `import { headers } from "next/headers";
export default async function Docs({ params }: { params: Promise<{ slug: string[] }> }) {
  return <p id="docs">{\`Docs catch-all \${(await params).slug.join("/")} x-pathname=\${(await headers()).get("x-pathname")}\`}</p>;
}
`,
  "app/docs/[slug]/page.tsx": `import { headers } from "next/headers";
export default async function Doc({ params }: { params: Promise<{ slug: string }> }) {
  return <p id="doc">{\`Doc \${(await params).slug} x-pathname=\${(await headers()).get("x-pathname")}\`}</p>;
}
`,
};

export function writeHintFixture(dir) {
  for (const [path, text] of Object.entries(HINT_FIXTURE)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
}

/**
 * What a developer adds to the migrated app without running the migration again: a new page route that
 * uses the existing shared action, and a new action (written as the migration writes them) that the
 * existing public page uses.
 */
export function addAfterMigration(dir) {
  const write = (path, text) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  write("src/routes/public/new/index.tsx", `import { createFileRoute } from "@tanstack/react-router";
import { SharedButton } from "../../../../app/shared-button";

export const Route = createFileRoute("/public/new/")({
  component: () => <main><h1 id="new">New</h1><SharedButton from="new" /></main>,
});
`);
  write("app/more-actions.ts", `import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { runAction, serverAction } from "../src/start/actions";
import { effect } from "./effects";

const moreAction$action = createServerOnlyFn(async function moreAction() {
  effect("more");
  return "MORE-SECRET";
});
const moreAction$fn = createServerFn({ method: "POST" })
  .validator((data: unknown[]) => data)
  .handler(({ data }) => runAction(() => moreAction$action(...(data as []))));
export const moreAction = serverAction<typeof moreAction$action>(moreAction$fn, 0, moreAction$action);
`);
  write("app/more-button.tsx", `"use client";
import { useState } from "react";
import { moreAction } from "./more-actions";
export function MoreButton() {
  const [out, setOut] = useState("");
  return <><button id="more" onClick={() => moreAction().then(setOut)}>more</button><output id="more-out">{out}</output></>;
}
`);
  const page = join(dir, "app/public/page.tsx");
  writeFileSync(page, readFileSync(page, "utf8")
    .replace('import { SharedButton } from "../shared-button";', 'import { SharedButton } from "../shared-button";\nimport { MoreButton } from "../more-button";')
    .replace('<SharedButton from="public" />', '<SharedButton from="public" />\n      <MoreButton />'));
}
