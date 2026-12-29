// The synthetic app tests/tools/parallel-slots-parity.mjs builds and tests/parallel-slots.test.ts migrates: three
// parallel route slots beside layouts of one route group.
//   @modal   default + `(.)items/[id]` (an intercepting route, a server page) + `[...rest]` returning null
//   @drawer  default + a client layout + `compose` with a loading file: a slot page of its own, at a URL
//            the main tree serves too (no interception)
//            + `(.)reports/new` with a loading file that can close (Escape, a button): a page that renders at
//            once and passes a promise for slow data to a Client Component, or waits first with `?wait=`
//   @panel   (beside a client layout one level down) default + `(..)notes/[id]`, a client page, no catch-all
// and one beside the root layout:
//   @toast   a default that renders something + `items`, a page of its own
const dialog = `"use client";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
export function Dialog({ id, kind, next }: { id: string; kind: string; next?: string }) {
  const router = useRouter();
  const hooks = usePathname() + "?" + useSearchParams().toString() + " " + JSON.stringify(Object.fromEntries(Object.entries(useParams()).sort(([a], [b]) => a.localeCompare(b))));
  return (
    <div role="dialog" id={kind} data-id={id} data-hooks={hooks}>
      <p>{kind} {id}</p>
      <button id={kind + "-back"} onClick={() => router.back()}>Close</button>
      <Link id={kind + "-parent"} href="/items" prefetch={false}>Close with a link</Link>
      <button id={kind + "-replace"} onClick={() => router.replace("/items")}>Close with replace</button>
      {next ? <Link id={kind + "-next"} href={next} prefetch={false}>Next</Link> : null}
    </div>
  );
}
`;

/** The app's files. `devDependencies` adds to its own (the browser test's Playwright). */
export function slotFixture(devDependencies = {}) {
  return {
  "package.json": JSON.stringify({
    name: "parallel-slots-parity", private: true, type: "module",
    dependencies: { next: "16.3.8", react: "19.2.7", "react-dom": "19.2.7" },
    devDependencies: {
      typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^24.0.0",
      ...devDependencies,
    },
  }),
  "tsconfig.json": JSON.stringify({
    compilerOptions: {
      target: "ES2022", lib: ["dom", "dom.iterable", "esnext"], module: "esnext", moduleResolution: "bundler",
      jsx: "preserve", strict: true, noEmit: true, skipLibCheck: true, esModuleInterop: true, isolatedModules: true,
      resolveJsonModule: true, allowJs: true, incremental: true, plugins: [{ name: "next" }],
    },
    include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
    exclude: ["node_modules"],
  }),
  "components/dialog.tsx": dialog,
  "components/ready.tsx": `"use client";
import { useEffect } from "react";
export function Ready() {
  useEffect(() => { document.documentElement.dataset.ready = "true"; }, []);
  return null;
}
`,
  "components/list.tsx": `"use client";
import Link from "next/link";
import { useState } from "react";
export function List() {
  const [mounted] = useState(() => Math.random().toString(36).slice(2));
  return (
    <section id="list" data-mounted={mounted}>
      <h1>Items</h1>
      <input id="draft" defaultValue="" />
      <Link id="open-1" href="/items/1" prefetch={false}>Item 1</Link>
      <Link id="open-2" href="/items/2" prefetch={false}>Item 2</Link>
      <Link id="open-note" href="/notes/7" prefetch={false}>Note 7</Link>
      <Link id="open-compose" href="/compose" prefetch={false}>Compose</Link>
      <Link id="open-report" href="/reports/new">New report</Link>
      <Link id="open-slow-report" href="/reports/new?wait=2500" prefetch={false}>New report, slowly</Link>
    </section>
  );
}
`,
  "app/layout.tsx": `import { Ready } from "../components/ready";
export default function RootLayout({ children, toast }: { children: React.ReactNode; toast: React.ReactNode }) {
  return <html lang="en"><body><Ready />{children}<footer>{toast}</footer></body></html>;
}
`,
    "app/@toast/default.tsx": `export default function ToastDefault() { return <span id="toast" data-id="default" />; }
`,
    "app/@toast/items/page.tsx": `export default function ItemsToast() { return <span id="toast" data-id="items" />; }
`,
  "app/page.tsx": `import Link from "next/link";
export default function Home() {
  return <main id="home"><Link id="home-note" href="/notes/7" prefetch={false}>Note 7</Link><Link id="home-items" href="/items" prefetch={false}>Items</Link></main>;
}
`,
  "app/(shop)/layout.tsx": `export default async function ShopLayout({ children, modal, drawer }: {
  children: React.ReactNode; modal: React.ReactNode; drawer: React.ReactNode;
}) {
  return <div id="shop"><div id="children">{children}</div><div id="modal-slot">{modal}</div><div id="drawer-slot">{drawer}</div></div>;
}
`,
  "app/(shop)/@modal/default.tsx": `export default function ModalDefault() { return null; }
`,
  "app/(shop)/@modal/[...rest]/page.tsx": `export default function ModalClosed() { return null; }
`,
  "app/(shop)/@modal/(.)items/[id]/page.tsx": `import { Dialog } from "../../../../../components/dialog";
export default async function ItemModal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Dialog kind="modal" id={id} next={"/items/" + (Number(id) + 1)} />;
}
`,
  // A dialog whose own UI can close it, used by the loading file and by the page: Escape and a button, both
  // router.back(). `Report` shows at once and reads slow data from a promise the server page passed.
  "components/report.tsx": `"use client";
import { Suspense, use, useEffect } from "react";
import { useRouter } from "next/navigation";
export function Closer({ id }: { id: string }) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") router.back(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
  return <button id={id + "-close"} onClick={() => router.back()}>Close</button>;
}
function Late({ data }: { data: Promise<string> }) {
  return <span id="report-late">{use(data)}</span>;
}
export function Report({ data }: { data: Promise<string> }) {
  return (
    <div role="dialog" id="report" data-id="new">
      <Closer id="report" />
      <Suspense fallback={<span id="report-waiting">waiting</span>}><Late data={data} /></Suspense>
    </div>
  );
}
`,
  "app/(shop)/@modal/(.)reports/new/loading.tsx": `import { Closer } from "../../../../../components/report";
export default function ReportLoading() { return <div id="report-loading"><Closer id="report-loading" /></div>; }
`,
  "app/(shop)/@modal/(.)reports/new/page.tsx": `import { Report } from "../../../../../components/report";
export default async function NewReport({ searchParams }: { searchParams: Promise<{ wait?: string }> }) {
  const { wait } = await searchParams;
  if (wait) await new Promise((done) => setTimeout(done, Number(wait)));
  const data = new Promise<string>((done) => setTimeout(() => done("late"), 2000));
  return <Report data={data} />;
}
`,
  // A page that is slow to render, with the same list: the dialog over it doesn't wait for it.
  "app/(shop)/slow/page.tsx": `import { List } from "../../../components/list";
export default async function Slow() {
  await new Promise((done) => setTimeout(done, 1500));
  return <List />;
}
`,
  "app/(shop)/reports/new/page.tsx": `export default function FullReport() { return <article id="full-report">New report, the full page</article>; }
`,
  "app/(shop)/@drawer/default.tsx": `export default function DrawerDefault() { return <span id="drawer-default">no drawer</span>; }
`,
  "app/(shop)/@drawer/layout.tsx": `"use client";
import { usePathname } from "next/navigation";
export default function DrawerLayout({ children }: { children: React.ReactNode }) {
  return usePathname() === "/compose" ? <div id="drawer-layout">{children}</div> : null;
}
`,
  "app/(shop)/@drawer/compose/loading.tsx": `export default function ComposeLoading() { return <p id="drawer-loading">Loading the drawer</p>; }
`,
  "app/(shop)/@drawer/compose/page.tsx": `import { Dialog } from "../../../../components/dialog";
export default async function ComposeDrawer({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  await new Promise((done) => setTimeout(done, 1500));
  return <Dialog kind="drawer" id={(await searchParams).from ?? "none"} />;
}
`,
  "app/(shop)/compose/page.tsx": `export { default } from "../items/page";
`,
  "app/(shop)/items/layout.tsx": `"use client";
export default function ItemsLayout({ children, panel }: { children: React.ReactNode; panel: React.ReactNode }) {
  return <div id="items-layout">{children}<aside id="panel-slot">{panel}</aside></div>;
}
`,
  "app/(shop)/items/page.tsx": `import { List } from "../../../components/list";
export default function Items() { return <List />; }
`,
  "app/(shop)/items/[id]/page.tsx": `export default async function Item({ params }: { params: Promise<{ id: string }> }) {
  return <article id="full" data-id={(await params).id}>Item {(await params).id}, the full page</article>;
}
`,
  "app/(shop)/items/@panel/default.tsx": `"use client";
export default function PanelDefault() { return null; }
`,
  "app/(shop)/items/@panel/(..)notes/[id]/page.tsx": `"use client";
import { use } from "react";
import { Dialog } from "../../../../../../components/dialog";
export default function NotePanel({ params }: { params: Promise<{ id: string }> }) {
  return <Dialog kind="panel" id={use(params).id} />;
}
`,
  "app/(shop)/notes/[id]/page.tsx": `export default async function Note({ params }: { params: Promise<{ id: string }> }) {
  return <article id="full-note" data-id={(await params).id}>Note {(await params).id}, the full page</article>;
}
`,
  };
}
