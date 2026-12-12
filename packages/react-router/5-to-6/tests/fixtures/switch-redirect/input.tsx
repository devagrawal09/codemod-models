import { Switch, Redirect } from "react-router-dom";
export const App = () => <Switch><Redirect exact from="/old" to="/new" /><Redirect push to="/new" /></Switch>;
