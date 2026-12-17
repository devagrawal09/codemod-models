// Vite's types for ?url imports and import.meta.env. Written by the Next.js to TanStack Start codemod.
/// <reference types="vite/client" />

// next.config's runtime options, evaluated when the app builds (src/start/next-config-at-build.ts).
declare module "virtual:next-to-start/config" {
  const config: import("./next/request").NextConfig;
  export default config;
}
