import { definePlugin } from "nitro";
export async function register() {}
// Written by the Next.js to TanStack Start codemod: Nitro runs this plugin when the server starts.
export default definePlugin(async (nitroApp) => {
  // As next start does when register() fails: the error, naming the hook, is logged once, and every
  // request answers with it as a 500 while the server keeps running. The plugin doesn't reject:
  // Nitro's async-plugin gate leaves a rejected plugin's promise unhandled ([unhandledRejection]).
  // Wrapped before the first await, so requests Nitro holds until register() settles get it too.
  let failed: unknown;
  const h3 = nitroApp.h3;
  if (h3) {
    const onRequest = h3.config.onRequest;
    h3.config.onRequest = (event) => {
      if (failed !== undefined) throw failed;
      return onRequest?.(event);
    };
  }
  try {
    await register();
  } catch (error) {
    if (error instanceof Error) error.message = `An error occurred while loading instrumentation hook: ${error.message}`;
    if (!h3) throw error;
    failed = error;
    console.error(error);
  }
});
