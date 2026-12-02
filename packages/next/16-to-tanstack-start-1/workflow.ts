// codemod workflow run -w packages/next/16-to-tanstack-start-1 -t path/to/app
// Moves one Next.js 16 app router app to TanStack Start. Run it on the app's
// directory, or on a monorepo root with --param app=apps/web.
import { step } from "codemod/workflow";
import { findStartApp, planStartRoutes, rewriteAppCode, rewriteAppConfig, writeStartRoutes } from "./src/index.ts";

export default async function main({ params }: { params: { app?: string } }) {
  const app = await step("Find the Next.js app", () => findStartApp(params));
  const plan = await step("Plan routes", () => planStartRoutes(app));
  const routes = await step("Write route files", () => writeStartRoutes(app, plan));
  const instrumentation = await step("Rewrite app code", () => rewriteAppCode(app, plan));
  const config = await step("Rewrite app config", () => rewriteAppConfig(app, instrumentation));
  return { app: app.dir, ...routes, ...config };
}
