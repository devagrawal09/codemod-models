// Nitro normally redirects an unmounted URL into its baseURL before Start can see it.
import appConfig from "virtual:next-to-start/config";
import { outsideBasePath, runNextPipeline } from "./next/request";

export default function mountGuard({ req, url }: { req: Request; url: URL }) {
  const basePath = (appConfig as { basePath?: string }).basePath;
  if (!outsideBasePath(url.pathname, basePath)) return;
  return runNextPipeline(req, { config: appConfig }, () => new Response(null, { status: 404 }));
}
