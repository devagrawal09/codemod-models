import type { ReactNode } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { CompositeComponent, createCompositeComponent } from "@tanstack/react-start/rsc";
import RootLayout from "../../app/layout";
import { DEFAULT_VIEWPORT, metadataToHead } from "../start/metadata";
import { NavigationError } from "../start/client-navigation";
import { blockingRouteWork, finishBlockingFlight } from "../start/route-work";



const loadRoot = createServerFn({ method: "GET" }).handler(async () => blockingRouteWork(async () => ({
  layout: await finishBlockingFlight(() => createCompositeComponent((props: { children?: ReactNode }) => RootLayout({ children: props.children }))),
  head: metadataToHead(undefined, undefined),
})));

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: () => loadRoot(),
  staleTime: Infinity,
  head: ({ loaderData }) => {
    const head = loaderData?.head ?? { meta: [], links: [] };
    return {
      ...head,
      meta: [{ charSet: "utf-8" }, ...(head.meta?.some((entry) => entry.name === "viewport") ? [] : [DEFAULT_VIEWPORT]), ...(head.meta ?? [])],
      links: [...(head.links ?? [])],
    };
  },
  shellComponent: RootDocument,
  component: RootComponent,
  errorComponent: typeof document === "undefined" ? undefined : NavigationError,
});

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  return (
    <CompositeComponent src={Route.useLoaderData().layout}>
      <Outlet />
    </CompositeComponent>
  );
}
