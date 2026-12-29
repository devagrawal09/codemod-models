// Nitro plugin: hands the build's map of which pages include each server action (server-function-pages.ts,
// the Vite plugin, fills PAGES in when it builds the server) to the request checks (src/start/next/request.ts,
// pageChecks). Under `vite dev` it stays null and the checks read the dev server's live map instead. Written
// by the Next.js to TanStack Start codemod.
import type { ServerFunctionPages } from "./server-function-pages";

/** Which plugin this hands over for: the plugin fills PAGES only into a file that names this, and stamps the map with it. */
const PROTOCOL = "next-to-start/server-function-pages@2";

const PAGES: ServerFunctionPages | null = null;

export default function serverFunctionPagesPlugin(): void {
  if (PAGES?.protocol === PROTOCOL) {
    (globalThis as { __nextToStartServerFunctionPages?: ServerFunctionPages }).__nextToStartServerFunctionPages = PAGES;
    return;
  }
  // A production server without its map would refuse every server action and route function: it doesn't
  // start. (A build plugin and this file from different versions of the migration, or a build that didn't
  // fill the map in.)
  // Written so that it erases to import.meta.env, which Vite replaces in the build (true) and in dev (false).
  if ((import.meta as { env?: { PROD?: boolean } }).env?.PROD === true) {
    const why = PAGES
      ? `its map comes from another version of src/start/server-function-pages.ts (${String(PAGES.protocol ?? "no protocol")}, this file expects ${PROTOCOL})`
      : "the build didn't fill in its map of which pages include each server action";
    const message = `[next-to-start] src/start/server-function-pages-runtime.ts: ${why}; every server action and route function would be refused, so the server doesn't start. Take both files from the same version of the migration and build again.`;
    console.error(message);
    throw new Error(message);
  }
}
