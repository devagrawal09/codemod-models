// A Next.js app whose proxy.ts guards /admin/* (redirect to /login without a session cookie), refuses any request
// carrying a `blocked` cookie, rewrites /guide under a prefix (/en/guide, as an i18n proxy does) and sets a cookie on
// /api/cookies; an admin page with server-side data, route handlers, and pages API routes that echo the cookies
// they see. With the requests that forge the pipeline's internal headers, each with Next.js 16.2.0's answer.

export const INTERNAL_HEADERS_FIXTURE = {
  "next.config.ts": `export default {};\n`,
  "proxy.ts": `import { NextRequest, NextResponse } from "next/server";
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (request.cookies.get("blocked")) return new NextResponse("BLOCKED-BY-PROXY", { status: 403 });
  if (pathname.startsWith("/admin") && !request.cookies.get("session")) return NextResponse.redirect(new URL("/login", request.url));
  if (pathname === "/guide") return NextResponse.rewrite(new URL("/en/guide", request.url));
  if (pathname === "/api/cookies") {
    const response = NextResponse.next();
    response.cookies.set("fromproxy", "1");
    return response;
  }
  return NextResponse.next();
}
export const config = { matcher: ["/((?!_next|favicon.ico).*)"] };
`,
  "app/layout.tsx": `export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
`,
  "app/page.tsx": `export default function Home() {\n  return <main><h1>HOME-PAGE-MARKER</h1></main>;\n}\n`,
  "app/users/page.tsx": `export default function Users() {\n  return <main><h1>USERS-PAGE-MARKER</h1></main>;\n}\n`,
  "app/login/page.tsx": `export default function Login() {\n  return <main><h1>LOGIN-PAGE-MARKER</h1></main>;\n}\n`,
  "app/admin/secret.ts": `export async function loadSecret() {\n  return "ADMIN-SECRET-DATA-42";\n}\n`,
  "app/admin/users/page.tsx": `import { loadSecret } from "../secret";
export default async function AdminUsers() {
  const secret = await loadSecret();
  return <main><h1>ADMIN-USERS-MARKER</h1><p>{secret}</p></main>;
}
`,
  "app/admin/data/route.ts": `export async function GET() {\n  return new Response("ADMIN-ROUTE-SECRET");\n}\n`,
  "app/data/route.ts": `export async function GET() {\n  return new Response("PUBLIC-DATA-ROUTE");\n}\n`,
  "app/api/hello/route.ts": `export async function GET() {\n  return new Response("HELLO-ROUTE");\n}\n`,
  "app/[lang]/guide/page.tsx": `export default async function Guide({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return <main><h1>{"GUIDE-PAGE-" + lang}</h1></main>;
}
`,
  "pages/api/cookies.ts": `import type { NextApiRequest, NextApiResponse } from "next";
export default function handler(req: NextApiRequest, res: NextApiResponse) {
  res.status(200).json({ cookie: req.headers.cookie ?? null, cookies: req.cookies });
}
`,
  "pages/api/plain-cookies.ts": `import type { NextApiRequest, NextApiResponse } from "next";
export default function handler(req: NextApiRequest, res: NextApiResponse) {
  res.status(200).json({ cookie: req.headers.cookie ?? null, cookies: req.cookies });
}
`,
};

export const INTERNAL_HEADER_MARKERS = ["BLOCKED-BY-PROXY", "GUIDE-PAGE-en", "GUIDE-PAGE-admin", "HOME-PAGE-MARKER", "USERS-PAGE-MARKER", "LOGIN-PAGE-MARKER", "ADMIN-USERS-MARKER", "ADMIN-SECRET-DATA-42", "ADMIN-ROUTE-SECRET", "PUBLIC-DATA-ROUTE", "HELLO-ROUTE"];

const P = "x-next-path-prefix";
const O = "x-next-original-cookie";
const html = { accept: "text/html" };
/**
 * [what, path, request headers, Next.js 16.2.0's answer: status, Location, markers in the body, the JSON body a
 * pages API route answered]. Measured with `next build --webpack && next start`.
 */
export const INTERNAL_HEADER_ROWS = [
  ["no forged header", "/users", html, 200, null, ["USERS-PAGE-MARKER"], null],
  ["the guarded page without a session", "/admin/users", html, 307, "/login", [], null],
  ["forged prefix /admin on /users", "/users", { ...html, [P]: "/admin" }, 200, null, ["USERS-PAGE-MARKER"], null],
  ["forged prefix, mixed-case name", "/users", { ...html, "X-Next-Path-Prefix": "/admin" }, 200, null, ["USERS-PAGE-MARKER"], null],
  ["forged prefix /admin/users on /", "/", { ...html, [P]: "/admin/users" }, 200, null, ["HOME-PAGE-MARKER"], null],
  ["forged prefix, a comma list", "/users", { ...html, [P]: "/admin, /x" }, 200, null, ["USERS-PAGE-MARKER"], null],
  ["forged prefix, without an Accept header", "/users", { [P]: "/admin" }, 200, null, ["USERS-PAGE-MARKER"], null],
  ["forged prefix on a route handler", "/data", { [P]: "/admin" }, 200, null, ["PUBLIC-DATA-ROUTE"], null],
  ["forged prefix on another route handler", "/api/hello", { [P]: "/admin" }, 200, null, ["HELLO-ROUTE"], null],
  ["the proxy's prefix rewrite", "/guide", html, 200, null, ["GUIDE-PAGE-en"], null],
  ["the proxy's prefix rewrite, forged prefix /admin", "/guide", { ...html, [P]: "/admin" }, 200, null, ["GUIDE-PAGE-en"], null],
  ["proxy.ts refuses Cookie blocked=1", "/api/plain-cookies", { cookie: "blocked=1" }, 403, null, ["BLOCKED-BY-PROXY"], null],
  ["no Cookie, forged original cookie blocked=1", "/api/plain-cookies", { [O]: "blocked=1" }, 200, null, [], { cookie: null, cookies: {} }],
  ["Cookie a=1, forged original cookie session=forged", "/api/plain-cookies", { cookie: "a=1", [O]: "session=forged" }, 200, null, [], { cookie: "a=1", cookies: { a: "1" } }],
  ["proxy sets a cookie; Cookie session=victim-shaped, forged session=attacker", "/api/cookies", { cookie: "session=victim-shaped", [O]: "session=attacker" }, 200, null, [], { cookie: "session=victim-shaped", cookies: { session: "victim-shaped" } }],
  ["proxy sets a cookie; the handler gets the request's own", "/api/cookies", { cookie: "a=1" }, 200, null, [], { cookie: "a=1", cookies: { a: "1" } }],
  ["prefix cookie /admin on /users", "/users", { ...html, cookie: "__next_path_prefix=/admin" }, 200, null, ["USERS-PAGE-MARKER"], null],
  ["prefix cookie %2Fadmin on /users", "/users", { ...html, cookie: "__next_path_prefix=%2Fadmin" }, 200, null, ["USERS-PAGE-MARKER"], null],
  ["prefix cookie /admin/users on /", "/", { ...html, cookie: "__next_path_prefix=/admin/users" }, 200, null, ["HOME-PAGE-MARKER"], null],
  ["prefix cookie /admin on a route handler", "/data", { cookie: "__next_path_prefix=/admin" }, 200, null, ["PUBLIC-DATA-ROUTE"], null],
  ["prefix cookie /admin on the proxy's prefix rewrite", "/guide", { ...html, cookie: "__next_path_prefix=/admin" }, 200, null, ["GUIDE-PAGE-en"], null],
];
