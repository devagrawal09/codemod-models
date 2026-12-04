import { next } from "@codemod-models/next-16";
import { docker } from "@codemod-models/docker-1";
import { taint } from "@codemod-models/taint-1";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import type { LoaderFunction } from "@remix-run/node";
import { kit } from "@acme/start-kit";

/** The model. */
export function tanstackStart() {
  return { routes: 1, nextCompat: { a: 1 }, uses: [next, docker, taint, createFileRoute, useState, kit] };
}
/** Names Remix. */
export const fromRemix = () => "@remix-run/react";
/** Its own module. */
export const startModule = () => "@tanstack/react-start";
/** English, not a module. */
export const message = () => "go to the next step";
/** Embedded code naming Next. */
export const template = () => `import Link from "next/link";\n`;
export type { LoaderFunction };
/** A bare name: weak, kept since the package imports Remix modules. */
export const label = () => "remix";
/** Start depends on Router: its model and modules are fine. */
export { fileRoutes } from "@codemod-models/tanstack-router-1";
/** Start does not depend on Query. */
export { queryKeys } from "@codemod-models/tanstack-query-5";
/** Router modules are Start's too; Query's are not. */
export const modules = () => ["@tanstack/react-router", "@tanstack/router-core", "@tanstack/react-query"];
