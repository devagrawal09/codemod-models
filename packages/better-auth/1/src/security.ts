import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: { name: "better-auth", ecosystem: "npm", modules: ["better-auth"], modeledFor: "1.x" },
  guards: [
    { api: "betterAuth().api.getSession", as: "identity", proves: "authentication", note: "returns the session of the request's cookies or headers, or null" },
    { api: "betterAuth().api.verifyApiKey", as: "identity", proves: "authentication" },
    { api: "betterAuth().api.userHasPermission", as: "identity", proves: "authorization" },
    { api: "getSessionCookie", as: "identity", proves: "authentication", note: "better-auth/cookies: reads the cookie without verifying the session" },
  ],
  actions: [
    { api: "betterAuth().api.removeUser", kind: "admin" },
    { api: "betterAuth().api.setRole", kind: "admin" },
    { api: "betterAuth().api.banUser", kind: "admin" },
    { api: "betterAuth().api.createUser", kind: "admin" },
  ],
  inert: ["betterAuth", "betterAuth().handler", "toNextJsHandler", "toNodeHandler", "fromNodeHeaders", "createAuthClient"],
};

/** Better Auth as the security models see it: `auth.api.getSession()` says who is calling; it rejects nothing by itself. */
export function security(): LibrarySecurity[] {
  return [SECURITY];
}
