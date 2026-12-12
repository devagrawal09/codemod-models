import { Switch, Route } from "react-router-dom";
export const App = () => <Switch><Route exact path="/"><Switch><Route exact path="/" component={Home} /></Switch></Route></Switch>;
