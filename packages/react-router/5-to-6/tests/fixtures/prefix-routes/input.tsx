import { Switch, Route } from "react-router-dom";
export const App = () => <Switch><Route path="/about"><About /></Route><Route path="/users"><Users /></Route><Route path="/"><Home /></Route></Switch>;
