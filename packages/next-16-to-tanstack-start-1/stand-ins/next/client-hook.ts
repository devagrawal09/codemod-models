import * as React from "react";

/** The client React build is also used for Client Component SSR. Only RSC lacks effects. */
export function requireClientComponent(hook: string): void {
  if (typeof React.useEffect !== "function") {
    throw new Error(`${hook} needs a Client Component. Add "use client" to the component or its client entry point.`);
  }
}
