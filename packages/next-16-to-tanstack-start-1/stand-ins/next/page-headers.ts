// Headers between a browser's server function call and the server pipeline (src/start/next/request.ts,
// src/start/next-page-request.ts). Written by the Next.js to TanStack Start codemod; shared by both
// sides, so it imports nothing.

/** The page a browser's server function call loads for. */
export const PAGE_LOCATION_HEADER = "x-next-to-start-page";
/** `<status> <location>` or `reload <path>`: what next.config or proxy.ts answered for that page. */
export const PAGE_REDIRECT_HEADER = "x-next-to-start-page-redirect";
