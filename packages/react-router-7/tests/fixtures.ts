// Small apps, one per way of declaring routes.

import { RR7 } from "./helpers.ts";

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

/** File routes under app/routes, read without a routes.ts. */
export const fileRoutes = {
  "package.json": RR7,
  "app/root.tsx": page("Root"),
  "app/routes/_index.tsx": `import { Link } from "react-router";

export default function Home() {
  return <Link to="/users/3">User</Link>;
}
`,
  "app/routes/users.tsx": `import type { Route } from "./+types/users";

export default function Users(_: Route.ComponentProps) {
  return null;
}
`,
  "app/routes/users.$id.tsx": page("User"),
};
