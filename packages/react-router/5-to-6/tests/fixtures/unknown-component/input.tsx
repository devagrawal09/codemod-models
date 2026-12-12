import { Switch, Route } from "react-router-dom";
import Screen from "./Screen";
export const App = () => <Switch><Route exact path="/" component={Screen} /></Switch>;
