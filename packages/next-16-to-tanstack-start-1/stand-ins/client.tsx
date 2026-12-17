// Start's client entry (its default, @tanstack/react-start's default-entry/client.tsx), with one change:
// redirect() and notFound() thrown by a component (a Client Component's effect calling next/navigation's
// redirect(), say) are caught by the router's boundaries, which navigate or render the not-found, as
// Next.js's do. Next.js doesn't report those as errors; React's default for a caught error logs it to the
// console, so it's left out for them. Written by the Next.js to TanStack Start codemod; vite.config names it
// as Start's client entry.
import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";
import { StartClient } from "@tanstack/react-start/client";
import { isNotFound, isRedirect } from "@tanstack/react-router";

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <StartClient />
    </StrictMode>,
    {
      // Typed by hydrateRoot's own option (its errorInfo isn't React's ErrorInfo under exactOptionalPropertyTypes).
      onCaughtError: (error, errorInfo) => {
        if (isRedirect(error) || isNotFound(error)) return;
        console.error(error, errorInfo.componentStack ?? "");
      },
    },
  );
});
