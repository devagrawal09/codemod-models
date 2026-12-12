import { Switch, Route } from "react-router-dom";
function Home() { return <h1>Home</h1>; }
function About() { return <h1>About</h1>; }
export const App = () => <Switch>
  <Route exact path="/" component={Home} />
  <Route exact path="/about" component={About} />
</Switch>;
