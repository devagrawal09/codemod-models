import { Switch, Route } from "react-router-dom";
export const App = () => <Switch><Route exact path="/:id" component={Product} /><Route exact path="/new" component={New} /></Switch>;
