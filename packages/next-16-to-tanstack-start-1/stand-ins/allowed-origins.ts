// Hosts besides the app's own whose pages may call its server functions (server actions included), as
// next.config's experimental.serverActions.allowedOrigins listed them under Next.js. Each is matched as Next.js
// matches them: a host (`app.example.com`, `localhost:3000`), with `*` for one label and `**` for any number
// (`*.example.com`). Empty: only the app's own origin may call. The list is checked and frozen when the server
// starts: an entry that could never match fails the start, named. src/start/next-page-request.ts reads it; the
// Next.js to TanStack Start codemod writes this file once and never changes it.
import { checkedOrigins } from "./next/allowed-origins";

export const allowedOrigins: readonly string[] = checkedOrigins([
  // "app.example.com",
]);
