// TODO(react-router-5-to-6): Review nested routes, Switch order/overlap, non-exact or dynamic paths, and component/render/children props.
import { Switch, Route } from "react-router-dom";
function Details({ match }) { return <span>{match.params.id}</span>; }
export function App() { return <Switch><Route exact path="/post/:id" component={Details} /></Switch>; }
