// Use the same rules as server startup, before app.config and NEXT_PUBLIC_* inlining.
// Written by the Next.js to TanStack Start codemod; vite.config imports it before anything else.
// Vite sets NODE_ENV (production for vite build) before it loads the config.
import { fileURLToPath } from "node:url";
import { loadEnvFiles } from "./runtime-env-bootstrap.mjs";

loadEnvFiles(fileURLToPath(new URL("../..", import.meta.url)), process.env.NODE_ENV !== "production");
