// Next.js loads the app's .env files into process.env for its build and server; Vite exposes only VITE_ ones.
// Written by the Next.js to TanStack Start codemod; vite.config imports it before anything else.
// Vite sets NODE_ENV (production for vite build) before it loads the config.
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";

const mode = process.env["NODE_ENV"] === "production" ? "production" : "development";
for (const [key, value] of Object.entries(loadEnv(mode, fileURLToPath(new URL("../..", import.meta.url)), ""))) process.env[key] ??= value;
