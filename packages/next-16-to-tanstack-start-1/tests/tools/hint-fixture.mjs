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
    devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^22.0.0", prettier: "^3.6.2" },
  }, null, 2),
  // As morphic (miurla/morphic): the app's formatter writes no semicolons, and the migration formats its
  // stand-ins with it; every import below that starts with @/ goes through tsconfig paths.
  ".prettierrc": JSON.stringify({ semi: false, singleQuote: true }),
  "next.config.ts": `export default {};\n`,
  "tsconfig.json": JSON.stringify({
    compilerOptions: { target: "ES2022", lib: ["dom", "dom.iterable", "esnext"], strict: true, module: "esnext", moduleResolution: "bundler", jsx: "preserve", noEmit: true, esModuleInterop: true, skipLibCheck: true, isolatedModules: true, resolveJsonModule: true, incremental: true, plugins: [{ name: "next" }], paths: { "@/*": ["./*"] } },
    include: ["next-env.d.ts", "**/*.ts", "**/*.tsx"], exclude: ["node_modules"],
  }, null, 2),
  // Every page gets x-pathname (the return path a layout guard reads, as codemod-app does); /admin also
  // needs a session cookie: a path-matched auth rule.
  "proxy.ts": `import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname + request.nextUrl.search;
  const guarded = request.nextUrl.pathname.startsWith("/admin") || request.nextUrl.pathname.startsWith("/vault/");
  if (guarded && !request.cookies.get("session")) {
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
  "app/layout.tsx": `import { Header } from "@/components/header";
import { ActionProvider } from "./provider";
import { rootAction } from "./root-actions";
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><Header /><ActionProvider action={rootAction}>{children}</ActionProvider></body>
    </html>
  );
}
`,
  "app/root-actions.ts": `"use server";
import { effect } from "./effects";
export async function rootAction() {
  effect("root");
  return "ROOT-OK";
}
`,
  "app/provider.tsx": `"use client";
import { createContext, useContext } from "react";
const ActionContext = createContext<(() => Promise<string>) | null>(null);
export function ActionProvider({ action, children }: { action: () => Promise<string>; children: React.ReactNode }) {
  return <ActionContext.Provider value={action}>{children}</ActionContext.Provider>;
}
export function useRootAction() {
  return useContext(ActionContext);
}
`,
  "app/provider-button.tsx": `"use client";
import { useState } from "react";
import { useRootAction } from "./provider";
export function ProviderButton() {
  const action = useRootAction();
  const [out, setOut] = useState("");
  return <><button id="provider" onClick={() => action?.().then(setOut)}>provider</button><output id="provider-out">{out}</output></>;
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
  // Morphic's two flows. Sign-up: a Server Component page -> a Client Component form -> the action, called
  // from an event handler with a plain object. Feedback: the root layout -> a Client Component header ->
  // a Client Component modal -> the action, from any page.
  "app/signup/page.tsx": `import { SignUpForm } from "@/components/sign-up-form";
export default function SignUp() {
  return <main><h1>Sign up</h1><SignUpForm token="t1" /></main>;
}
`,
  "components/sign-up-form.tsx": `"use client";
import { useState } from "react";
import { signUp } from "@/lib/actions/auth";
export function SignUpForm({ token }: { token: string }) {
  const [email, setEmail] = useState("a@example.com");
  const [out, setOut] = useState("");
  return <><input id="email" value={email} onChange={(e) => setEmail(e.target.value)} /><button id="sign-up" onClick={async () => setOut((await signUp({ email, token })).ok ? "SIGNED-UP" : "NO")}>sign up</button><output id="sign-up-out">{out}</output></>;
}
`,
  "lib/actions/auth.ts": `"use server";
import { effect } from "@/app/effects";
export async function signUp(credentials: { email: string; token?: string }) {
  effect("signup " + credentials.email);
  return { ok: true };
}
`,
  "components/header.tsx": `"use client";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { FeedbackModal } from "./feedback-modal";
export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return <header><button id="feedback-open" onClick={() => setOpen(true)}>feedback</button>{open ? <FeedbackModal page={pathname} /> : null}</header>;
}
`,
  "components/feedback-modal.tsx": `"use client";
import { useState, useTransition } from "react";
import { submitFeedback } from "@/lib/actions/site-feedback";
export function FeedbackModal({ page }: { page: string }) {
  const [pending, start] = useTransition();
  const [out, setOut] = useState("");
  return <><button id="feedback-send" disabled={pending} onClick={() => start(async () => setOut((await submitFeedback({ sentiment: "positive", message: "hi", pageUrl: page })).ok ? "FEEDBACK-SENT" : "NO"))}>send</button><output id="feedback-out">{out}</output></>;
}
`,
  "lib/actions/site-feedback.ts": `"use server";
import { effect } from "@/app/effects";
export async function submitFeedback(data: { sentiment: string; message: string; pageUrl: string }) {
  effect("feedback " + data.message + " " + data.pageUrl);
  return { ok: true };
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
import { /* the shared action */ sharedAction } from "./shared-actions";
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
import { ProviderButton } from "../provider-button";
import { SharedButton } from "../shared-button";
export default function Public() {
  return (
    <main>
      <h1 id="public">Public</h1>
      <Link id="to-admin" href="/admin">admin</Link> <Link id="to-guarded" href="/guarded">guarded</Link> <Link id="to-self" href="/self">self</Link>
      <SharedButton from="public" />
      <ProviderButton />
    </main>
  );
}
`,
  // (i) protected by proxy.ts's path rule only.
  "app/admin-actions.ts": `"use server";
import { effect } from "./effects";
export async function adminFormAction(formData: FormData) {
  effect("admin form " + formData.get("note"));
}
`,
  "app/admin/page.tsx": `import { adminFormAction } from "../admin-actions";
import { effect } from "../effects";
import { InlineButton } from "../inline-button";
import { SharedButton } from "../shared-button";
export default function Admin() {
  async function adminInline() {
    "use server";
    effect("inline admin");
    return "INLINE-SECRET-ADMIN";
  }
  return <main><p id="secret">SECRET-ADMIN</p><SharedButton from="admin" /><InlineButton action={adminInline} /><form action={adminFormAction}><input name="note" defaultValue="hi" /><button id="form-action" type="submit">form</button></form></main>;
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
  // A layout whose data is protected only through its pages: proxy.ts covers /vault/... and there is no /vault page.
  "app/vault/layout.tsx": `export default function VaultLayout({ children }: { children: React.ReactNode }) {
  return <section><p id="vault">SECRET-VAULT-LAYOUT</p>{children}</section>;
}
`,
  "app/vault/inside/page.tsx": `export default function Inside() {
  return <p id="secret">SECRET-VAULT-PAGE</p>;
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
  // The action facade's shape (dev/next-start-battle-oss): the "use server" code in an implementation file,
  // the module pages import exporting each action by renaming a local binding (here above its declaration),
  // one of them also as the default export.
  write("app/facade-actions.next-action-implementation.server.ts", `import { effect } from "./effects";
export async function facadeAction(from: string) {
  effect("facade " + from);
  return "FACADE-OK";
}
export async function facadeOther() {
  effect("facade other");
  return "FACADE-OTHER";
}
`);
  write("app/facade-actions.ts", `// Generated RPC references. The implementation is never loaded by the browser.
import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { runAction, serverAction } from "../src/start/actions";
import * as implementation from "./facade-actions.next-action-implementation.server";

export { facadeAction$reference as facadeAction };

const facadeAction$action = createServerOnlyFn(implementation["facadeAction"]);
const facadeAction$fn = createServerFn({ method: "POST" })
  .validator((data: unknown[]) => data)
  .handler(({ data }) => runAction(() => facadeAction$action(...(data as Parameters<(typeof implementation)["facadeAction"]>))));
const facadeAction$reference = serverAction<(typeof implementation)["facadeAction"]>(facadeAction$fn, 1, facadeAction$action);

const facadeOther$action = createServerOnlyFn(implementation["facadeOther"]);
const facadeOther$fn = createServerFn({ method: "POST" })
  .validator((data: unknown[]) => data)
  .handler(({ data }) => runAction(() => facadeOther$action(...(data as []))));
const facadeOther$reference = serverAction<(typeof implementation)["facadeOther"]>(facadeOther$fn, 0, facadeOther$action);
export { facadeOther$reference as facadeOther };
export default facadeAction$reference;
`);
  write("app/facade-button.tsx", `"use client";
import { useState } from "react";
import send from "./facade-actions";
export function FacadeButton() {
  const [out, setOut] = useState("");
  return <><button id="facade" onClick={() => send("button").then(setOut)}>facade</button><output id="facade-out">{out}</output></>;
}
`);
  // An action that calls another (seam review of 41c0ee89), in the facade's shape: chainOther's facade
  // loads its implementation with import() inside the server-only function, and the implementation calls
  // chainFeat. /public's button imports only chainOther.
  write("app/chain-feat.ts", `import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { runAction, serverAction } from "../src/start/actions";
import { effect } from "./effects";

const chainFeat$action = createServerOnlyFn(async function chainFeat() {
  effect("chain feat");
  return "CHAIN-FEAT";
});
const chainFeat$fn = createServerFn({ method: "POST" })
  .validator((data: unknown[]) => data)
  .handler(({ data }) => runAction(() => chainFeat$action(...(data as []))));
export const chainFeat = serverAction<typeof chainFeat$action>(chainFeat$fn, 0, chainFeat$action);
`);
  write("app/chain-other.next-action-implementation.server.ts", `import { chainFeat } from "./chain-feat";
import { effect } from "./effects";
export async function chainOther() {
  effect("chain other");
  return chainFeat();
}
`);
  write("app/chain-other.ts", `// Generated RPC references. The implementation is never loaded by the browser.
import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { runAction, serverAction } from "../src/start/actions";
import type * as implementation from "./chain-other.next-action-implementation.server";

const chainOther$action = createServerOnlyFn((async (...args: Parameters<(typeof implementation)["chainOther"]>) => (await import("./chain-other.next-action-implementation.server"))["chainOther"](...args)) as typeof implementation["chainOther"]);
const chainOther$fn = createServerFn({ method: "POST" })
  .validator((data: unknown[]) => data)
  .handler(({ data }) => runAction(() => chainOther$action(...(data as []))));
export const chainOther = serverAction<typeof implementation["chainOther"]>(chainOther$fn, 0, chainOther$action);
`);
  write("app/chain-button.tsx", `"use client";
import { useState } from "react";
import { chainOther } from "./chain-other";
export function ChainButton() {
  const [out, setOut] = useState("");
  return <><button id="chain" onClick={() => chainOther().then(setOut)}>chain</button><output id="chain-out">{out}</output></>;
}
`);
  write("app/typed-actions.ts", `import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { runAction, serverAction } from "../src/start/actions";
import { effect } from "./effects";

const typedAction$action = createServerOnlyFn(async function typedAction() {
  effect("typed");
  return "TYPED-SECRET";
});
const typedAction$fn = createServerFn({ method: "POST" })
  .validator((data: unknown[]) => data)
  .handler(({ data }) => runAction(() => typedAction$action(...(data as []))));
export const typedAction: () => Promise<string> = serverAction<typeof typedAction$action>(typedAction$fn, 0, typedAction$action);
`);
  write("app/typed-button.tsx", `"use client";
import { typedAction } from "./typed-actions";
export function TypedButton() {
  return <button id="typed" onClick={() => typedAction()}>typed</button>;
}
`);
  // A route file written by hand, with createFileRoute under another name, under proxy.ts's /admin rule.
  // A helper next to it that the router ignores (its "-" prefix), with a server function of its own.
  write("src/routes/admin/extra/-data.ts", `import { createServerFn } from "@tanstack/react-start";

export const loadHelper = createServerFn({ method: "GET" }).handler(async () => "SECRET-HELPER");
`);
  write("src/routes/admin/extra/index.tsx", `import { createFileRoute as defineRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { loadHelper } from "./-data";

const loadExtra = createServerFn({ method: "GET" })
  .validator((data: { params: Record<string, string> }) => data)
  .handler(async () => "SECRET-EXTRA");

export const Route = defineRoute("/admin/extra/")({
  loader: async ({ params }) => [await loadExtra({ data: { params } }), await loadHelper()],
  component: () => null,
});
`);
  // The pages as the app's formatter left them (quotes, semicolons): an import on top, a button after the
  // shared one. An edit that finds nothing throws, so a row can't pass on a page that wasn't changed.
  const edit = (file, importLine, button, more) => {
    const path = join(dir, file);
    const before = readFileSync(path, "utf8");
    const after = importLine + "\n" + before.replace(button, (found) => found + more);
    if (after.length === importLine.length + 1 + before.length) throw new Error(`addAfterMigration: no ${button} in ${file}`);
    writeFileSync(path, after);
  };
  edit("app/admin/page.tsx", 'import { TypedButton } from "../typed-button";', /<SharedButton from=["']admin["'] \/>/, "<TypedButton />");
  edit("app/public/page.tsx", 'import { MoreButton } from "../more-button";\nimport { FacadeButton } from "../facade-button";\nimport { ChainButton } from "../chain-button";', /<SharedButton from=["']public["'] \/>/, "<MoreButton /><FacadeButton /><ChainButton />");
}
