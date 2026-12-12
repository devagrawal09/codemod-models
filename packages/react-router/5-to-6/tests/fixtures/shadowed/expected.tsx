// TODO(react-router-5-to-6): Review remaining v5 API usage, routes outside Switch, or shadowed router bindings.
import { Switch, Route } from "react-router-dom"; function Screen() { return <b>Screen</b>; }
export function App(Switch) { return <Switch><Route exact path="/" component={Screen} /></Switch>; }
