# Gaps in react-router-5-to-6

What the migration doesn't do yet, and the jssg gaps it hit. The model's own gaps are in
[../5/GAPS.md](../5/GAPS.md).

- **Nested routes stay manual.** More than one `<Switch>` may mean a descendant route tree rendered from another component. The migration can't distinguish that from independent trees, so it leaves them for review rather than keeping potentially wrong absolute paths. Nested routes into v6 nesting with `<Outlet>`, `useRouteMatch`, `withRouter`, `Prompt`, `render` props, `match` reads in route components, and `StaticRouter` redirects each leave a TODO.
- **One file at a time.** A route component imported from another file is left for you even when the model could read it (`componentOf` sees `source: "import"`); following it into its file is the next step.
- **Raw-position edits.** The TODO comment and the appended `Route` import are node edits (`first.replace(comment + text)`, the specifier replaced with `Navigate, Route`), because codemod 2.2 refuses edits without a file.
- **v6 writes are text.** The React Router 6 model offers `ensureApi`, `apiOf` and route edits on v6 route trees, but no builder for a v6 element route from parts, so the migration writes `<Route path element />` as text. A `routeElement({ path, element })` helper in react-router-6 would move that knowledge where it belongs.
- **The bump waits for the whole app.** Any file left for you keeps the app's `react-router-dom` on 5. Files that did migrate already use v6 APIs, so the app builds again only once the TODOs are done and the bump runs (run the workflow again).
