// Small apps, one per way of declaring routes.

import { RR6 } from "./helpers.ts";

/** A data router: route objects. */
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

/** Declarative routes: <Routes> and <Route>. */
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
