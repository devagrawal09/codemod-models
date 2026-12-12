// Small React Router 5 apps.

import { RR5 } from "./helpers.ts";

/** A <Switch> of routes and redirects, nested routes, links from other files and useHistory. */
export const app = {
  "package.json": RR5,
  "src/App.tsx": `import { BrowserRouter, Switch as S, Route, Redirect } from "react-router-dom";
import { Users } from "./users";
import { Nav } from "./nav";

function Home() {
  return <h1>Home</h1>;
}

function About(props) {
  return <h1>{props.match.url}</h1>;
}

export function App() {
  return (
    <BrowserRouter>
      <Nav />
      <S>
        <Route exact path="/" component={Home} />
        <Route path="/about" component={About} />
        <Route path="/users">
          <Users />
        </Route>
        <Route path="/team/:teamId" render={({ match }) => <b>{match.params.teamId}</b>} />
        <Redirect exact from="/old" to="/about" />
        <Route path="/legal" component={Home} />
        <Route>{() => <p>Not found</p>}</Route>
      </S>
    </BrowserRouter>
  );
}
`,
  "src/users.tsx": `import { Route, Switch, useHistory, useRouteMatch } from "react-router-dom";

export function Users() {
  const match = useRouteMatch();
  const history = useHistory();
  history.listen(() => {});
  return (
    <Switch>
      <Route exact path="/users/:id" children={<button onClick={() => history.push("/users/7/edit")}>edit</button>} />
      <Route path={\`\${match.path}/edit\`} />
    </Switch>
  );
}
`,
  "src/nav.tsx": `import { Link, NavLink } from "react-router-dom";
import * as RR from "react-router-dom";

export function Nav({ id }: { id: string }) {
  return (
    <nav>
      <Link to="/about">About</Link>
      <NavLink to={\`/users/\${id}\`}>User</NavLink>
      <RR.Link to={{ pathname: "/team/core" }}>Team</RR.Link>
      <a href="/legal">Legal</a>
    </nav>
  );
}
`,
};
