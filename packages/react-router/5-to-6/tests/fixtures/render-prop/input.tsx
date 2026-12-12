"use client";
import { Switch, Route } from "react-router-dom";
export const App = () => <Switch><Route exact path="/" render={({ match }) => <Panel match={match} />} /></Switch>;
