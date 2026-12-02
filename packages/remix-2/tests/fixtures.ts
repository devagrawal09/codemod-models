// A small Remix 2 app with file routes.

import { REMIX2 } from "./helpers.ts";

const page = (name: string) => `export default function ${name}() {\n  return null;\n}\n`;

/** File routes under app/routes. */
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
