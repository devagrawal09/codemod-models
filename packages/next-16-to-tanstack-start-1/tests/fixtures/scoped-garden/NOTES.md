# Scoped styles in client components

`npm run test:scoped-styles` compares the source and migrated production builds
before hydration, after hydration, and after a client-side navigation. Expect
matching computed styles for scoped, dynamic, global, and imported CSS,
including pseudo-elements and keyframes. An ordinary style edit should take
effect after rebuilding.
