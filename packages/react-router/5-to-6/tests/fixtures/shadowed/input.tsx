import { Switch, Route } from "react-router-dom"; function Screen() { return <b>Screen</b>; }
export function App(Switch) { return <Switch><Route exact path="/" component={Screen} /></Switch>; }
