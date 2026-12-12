import { Switch, Route } from "react-router-dom";
export const App = () => <Switch><Route path="/team"><Team /></Route><Route exact path="/team/new"><New /></Route></Switch>;
