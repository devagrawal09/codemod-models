// TODO(react-router-5-to-6): Review nested routes, Switch order/overlap, non-exact or dynamic paths, and component/render/children props.
import { Switch, Route } from "react-router-dom";
import Screen from "./Screen";
export const App = () => <Switch><Route exact path="/" component={Screen} /></Switch>;
