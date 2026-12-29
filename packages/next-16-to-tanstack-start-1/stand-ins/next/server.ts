// next/server for app code. Nitro and native config tools import server-core directly:
// Start's server entry also pulls in the app router and must not enter their graph.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- Native Node needs the extension.
// @ts-ignore The app's tsconfig may disallow TypeScript import extensions.
export * from "./server-core.ts";

/** Load Start's server-only helper on first use, not when Node tools import next/server. */
export async function connection(): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment -- Native Node needs the extension.
  // @ts-ignore The app's tsconfig may disallow TypeScript import extensions.
  return (await import("./connection.ts")).connection();
}
