// Small apps, one per way of declaring routes.

import { REMIX2, RR6, RR7 } from "./helpers.ts";

const page = (name: string) => `export default function ${name}() {\n  return null;\n}\n`;

/** React Router 7 framework mode: app/routes.ts. */
export const framework = {
  "package.json": RR7,
  "app/root.tsx": page("Root"),
  "app/routes.ts": `import { type RouteConfig, index, layout, prefix, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("users", "routes/users.tsx", [
    route(":id", "routes/user.tsx"),
  ]),
  layout("routes/auth.tsx", [route("login", "routes/login.tsx")]),
  ...prefix("admin", [route("stats", "routes/stats.tsx")]),
] satisfies RouteConfig;
`,
  "app/routes/home.tsx": `import { Link, href, redirect } from "react-router";

export function loader({ request }) {
  if (!request.headers.get("cookie")) throw redirect("/login");
  return null;
}

export default function Home({ id }) {
  return (
    <nav>
      <Link to="/users">Users</Link>
      <Link to={\`/users/\${id}?tab=posts\`}>Profile</Link>
      <a href={href("/users/:id", { id })}>Raw</a>
    </nav>
  );
}
`,
  "app/routes/users.tsx": page("Users"),
  "app/routes/user.tsx": `import { useParams } from "react-router";
import type { Route } from "./+types/user";

export async function loader({ params }: Route.LoaderArgs) {
  return { id: params.id };
}

export default function User({ loaderData }: Route.ComponentProps) {
  const { id } = useParams<{ id: string }>();
  return id ?? loaderData.id;
}
`,
  "app/routes/auth.tsx": page("Auth"),
  "app/routes/login.tsx": page("Login"),
  "app/routes/stats.tsx": page("Stats"),
};

/** Remix 2 file routes (React Router 7's flatRoutes() reads the same names). */
export const fileRoutes = {
  "package.json": REMIX2,
  "app/root.tsx": page("Root"),
  "app/routes/_index.tsx": `import { Link } from "@remix-run/react";

export default function Home() {
  return <Link to="/users/3/edit">Edit</Link>;
}
`,
  "app/routes/users.tsx": page("Users"),
  "app/routes/users.$id.tsx": `import { useParams, useRouteLoaderData } from "@remix-run/react";

export default function User() {
  const params = useParams();
  useRouteLoaderData("routes/users.$id");
  return params.id;
}
`,
  "app/routes/users.$id.edit/route.tsx": `import { helper } from "./helper";

export default function Edit({ params }) {
  return helper(params.id);
}
`,
  "app/routes/users.$id.edit/helper.ts": "export const helper = (x) => x;\n",
  "app/routes/_auth.tsx": page("Auth"),
  "app/routes/_auth.login.tsx": page("Login"),
  "app/routes/files.$.tsx": page("Files"),
  "app/routes/sitemap[.]xml.tsx": page("Sitemap"),
};

/** React Router 6 data router: route objects. */
export const dataRouter = {
  "package.json": RR6,
  "src/main.tsx": `import { createBrowserRouter, Navigate, useNavigate } from "react-router-dom";
import { routes as admin } from "./admin";
import { User } from "./user";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <Home />,
    children: [
      { path: "users/:id", element: <User />, loader: async ({ params }) => fetchUser(params.id) },
      { index: true, element: <Navigate to="users/1" /> },
    ],
  },
  { path: "/admin", children: admin },
  { path: "/reports", lazy: () => import("./reports") },
]);

function Home() {
  const navigate = useNavigate();
  return <button onClick={() => navigate("/users/2")} />;
}

declare function fetchUser(id: string): Promise<unknown>;
`,
  "src/admin.tsx": `export const routes = [{ path: "audit", element: null }];
`,
  "src/user.tsx": `import { useParams } from "react-router-dom";

export function User() {
  const params = useParams();
  return params.id;
}
`,
  "src/reports.tsx": `export async function loader() {
  return [];
}

export function Component() {
  return null;
}
`,
};

/** React Router 6 declarative routes: <Routes> and <Route>. */
export const declarative = {
  "package.json": RR6,
  "src/app.tsx": `import { Link as To, Route, Routes } from "react-router-dom";
import * as RR from "react-router-dom";

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route path="teams/:teamId" element={<Team />} />
        <Route path="about" element={<About />} />
      </Route>
    </Routes>
  );
}

function Layout() {
  return <To to="teams/7">Team 7</To>;
}

function Team() {
  const { teamId } = RR.useParams();
  return <RR.Link to="/about">{teamId}</RR.Link>;
}

function About() {
  return null;
}

function Link(props: { to: string }) {
  return null;
}

export const local = <Link to="/not-a-router-link" />;
`,
};
