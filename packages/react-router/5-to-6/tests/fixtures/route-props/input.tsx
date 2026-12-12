import { Switch, Route } from "react-router-dom";
function Details({ match }) { return <span>{match.params.id}</span>; }
export function App() { return <Switch><Route exact path="/post/:id" component={Details} /></Switch>; }
