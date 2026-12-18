// Vite's types for ?url imports and import.meta.env. Written by the Next.js to TanStack Start codemod.
/// <reference types="vite/client" />

// Nitro generates this module at build time; the proxy plugin only needs file locations and encodings.
declare module "#nitro/virtual/public-assets-data" {
  const inventory: Record<string, { path: string; encoding?: string }>;
  export default inventory;
}

declare module "virtual:next-to-start/nitro-static" {
  /** Nitro's static handler (next-config-at-build.ts's NITRO_STATIC_ID). */
  const handler: unknown;
  export default handler;
}

// next.config's runtime options, evaluated when the app builds (src/start/next-config-at-build.ts).
declare module "virtual:next-to-start/config" {
  const config: import("./next/request").NextConfig;
  export default config;
  /** next.config's headers() rules, as the app was built with them. */
  export const headerRules: import("./next/request").HeaderRules;
}

// The environment variables the migration's own files read, declared so `process.env.X` typechecks under
// noPropertyAccessFromIndexSignature: they must stay in that dot form, the only one Vite's define replaces
// (in vite dev it knows no other; tests/env-reads.test.ts). NODE_ENV as Next.js declared it (next-env.d.ts,
// which the migration removes), so an app that declared it the same way still merges with it.
declare namespace NodeJS {
  interface ProcessEnv {
    readonly NODE_ENV: "development" | "production" | "test";
    NEXT_MANUAL_SIG_HANDLE?: string | undefined;
    NEXT_RUNTIME?: string | undefined;
    NEXT_TO_START_DEV_PUBLIC_DIR?: string | undefined;
    NEXT_TO_START_KEEP_TRAILING_SLASH?: string | undefined;
    NEXT_TO_START_SERVER_FUNCTION_PAGES?: string | undefined;
    SERVER_SHUTDOWN_TIMEOUT?: string | undefined;
    TSS_SERVER_FN_BASE?: string | undefined;
    TURBOPACK?: string | undefined;
  }
}
