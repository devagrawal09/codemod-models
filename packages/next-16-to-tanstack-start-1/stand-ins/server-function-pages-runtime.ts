// Nitro plugin: hands the build's map of which pages include each server action (server-function-pages.ts,
// the Vite plugin, fills PAGES in when it builds the server) to the request checks (src/start/next/request.ts,
// pageChecks). Under `vite dev` it stays null and the checks read the dev server's live map instead. Written
// by the Next.js to TanStack Start codemod.
import type { ServerFunctionPages } from "./server-function-pages";

const PAGES: ServerFunctionPages | null = null;

export default function serverFunctionPagesPlugin(): void {
  if (PAGES) (globalThis as { __nextToStartServerFunctionPages?: ServerFunctionPages }).__nextToStartServerFunctionPages = PAGES;
}
