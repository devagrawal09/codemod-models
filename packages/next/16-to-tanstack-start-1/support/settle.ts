// Written by the Next.js to TanStack Start codemod.
import { Children, createElement, Fragment, isValidElement, type ReactElement, type ReactNode } from "react";

/**
 * What a page or layout called as a function hands back, with an async component at its top run now.
 * Vite's RSC plugin (@vitejs/plugin-rsc) wraps a server component whose module imports CSS in one that renders the CSS
 * links and then the component, so calling the page runs only the wrapper; the page itself would run
 * while the route renders, where the notFound() and redirect() it throws no longer reach the loader.
 */
export async function settle(node: unknown): Promise<ReactNode> {
  // A page that only throws (notFound()) returns nothing.
  if (!isValidElement(node)) return node as ReactNode;
  const { type, props } = node as ReactElement<{ children?: ReactNode }>;
  if (type === Fragment) return createElement(Fragment, { key: node.key }, ...(await Promise.all(Children.toArray(props.children).map(settle))));
  if (typeof type === "function" && type.constructor.name === "AsyncFunction") return (type as (p: unknown) => Promise<ReactNode>)(props);
  return node;
}
