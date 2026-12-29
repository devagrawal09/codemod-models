// Headers between a browser's server function call and the server pipeline (src/start/next/request.ts,
// src/start/next-page-request.ts). Written by the Next.js to TanStack Start codemod; shared by both
// sides, so it imports nothing.

/** The page a browser's server function call loads for: a hint, which the server checks against the function's route. */
export const PAGE_LOCATION_HEADER = "x-next-to-start-page";