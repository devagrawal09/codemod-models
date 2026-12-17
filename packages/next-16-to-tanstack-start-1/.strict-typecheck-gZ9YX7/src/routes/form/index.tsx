import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { renderServerComponent } from "@tanstack/react-start/rsc";
import { blockingRouteWork, finishBlockingFlight } from "../../start/route-work";
import Page from "../../../app/form/page";

const loadPage = createServerFn({ method: "GET" })
  .validator((data: { params: Record<string, string>; search: Record<string, unknown> }) => data)
  .handler(async () => {return blockingRouteWork(async () => {
    const page = <Page />;
    const rendered = await finishBlockingFlight(() => renderServerComponent(page ?? null));
    
    return { page: rendered };
  });});

export const Route = createFileRoute("/form/")({
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ params, deps }) => loadPage({ data: { params: params as Record<string, string>, search: deps.search as Record<string, unknown> } }),
  component: RouteComponent,
});

function RouteComponent() {
  return Route.useLoaderData().page;
}
