import { createFileRoute } from "@tanstack/react-router";
import { appRouteResponse } from "../../../start/next/server";
import { GET } from "../../../../app/api/data/route";

export const Route = createFileRoute("/api/data")({
  server: {
    handlers: {
      GET: () => appRouteResponse(() => GET()),
      OPTIONS: () => new Response(null, { status: 204, headers: { Allow: "GET, HEAD, OPTIONS" } }),
      POST: () => new Response(null, { status: 405 }),
      PUT: () => new Response(null, { status: 405 }),
      DELETE: () => new Response(null, { status: 405 }),
      PATCH: () => new Response(null, { status: 405 }),
    },
  },
});
