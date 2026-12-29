"use client";

// next/link on TanStack Router's <Link>. Written by the Next.js to TanStack Start codemod.
import type { AnchorHTMLAttributes, MouseEvent, Ref } from "react";
import { Link as RouterLink, useRouter } from "@tanstack/react-router";

import { parseSearch } from "../search";
import { interceptedNavigation } from "../slots";

type Query = string | Record<string, string | number | boolean | readonly (string | number | boolean)[] | null | undefined>;
export interface UrlObject {
  pathname?: string | null;
  query?: Query | null;
  search?: string | null;
  hash?: string | null;
}
export type Url = string | UrlObject;

export interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: Url;
  replace?: boolean;
  scroll?: boolean;
  prefetch?: boolean | "auto" | null;
  shallow?: boolean;
  passHref?: boolean;
  legacyBehavior?: boolean;
  locale?: string | false;
  ref?: Ref<HTMLAnchorElement>;
  /** Called before a client-side navigation; `event.preventDefault()` cancels it. */
  onNavigate?: (event: { preventDefault(): void }) => void;
}

export function formatUrl(url: Url): string {
  if (typeof url === "string") return url;
  let search = url.search ?? "";
  if (!search && url.query) {
    if (typeof url.query === "string") search = url.query;
    else {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(url.query)) {
        if (value === null || value === undefined) continue;
        for (const item of Array.isArray(value) ? value : [value]) params.append(key, String(item));
      }
      search = params.toString();
    }
  }
  if (search && !search.startsWith("?")) search = `?${search}`;
  const hash = url.hash ? (url.hash.startsWith("#") ? url.hash : `#${url.hash}`) : "";
  return `${url.pathname ?? ""}${search}${hash}`;
}

function isExternal(href: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//");
}

/** next/link's own props that an <a> doesn't take. */
const NOT_FORWARDED = ["shallow", "passHref", "legacyBehavior", "locale"] as const;

export default function Link({ href, replace, scroll, prefetch, ref, onNavigate, onClick, ...given }: LinkProps) {
  const rest: Omit<typeof given, (typeof NOT_FORWARDED)[number]> = { ...given };
  for (const name of NOT_FORWARDED) Reflect.deleteProperty(rest, name);
  const target = formatUrl(href);
  // Outside a router (a component rendered on its own, as in a test), next/link renders a plain anchor.
  const router = useRouter({ warn: false });
  if (!router || isExternal(target) || target.startsWith("#")) return <a ref={ref} href={target} onClick={onClick} {...rest} />;
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    // Next.js calls onNavigate only for a plain left click that the app navigates itself.
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    onNavigate?.({ preventDefault: () => event.preventDefault() });
    const anchorTarget = event.currentTarget.target;
    if (event.defaultPrevented || (anchorTarget && anchorTarget !== "_self")) return;
    // A URL an intercepting route of a mounted slot serves from here opens in that slot (src/start/slots.tsx);
    // the anchor's href stays the URL, so a new tab or a reload is its own page.
    const intercepted = interceptedNavigation(router, target);
    if (!intercepted) return;
    event.preventDefault();
    void router.navigate({ ...intercepted, ...(replace === undefined ? {} : { replace }), ...(scroll === undefined ? {} : { resetScroll: scroll }) } as never);
  };
  const [beforeHash, hash] = target.split("#", 2) as [string, string | undefined];
  const [pathname, searchStr = ""] = beforeHash.split("?", 2) as [string, string | undefined];
  return (
    <RouterLink
      ref={ref}
      to={(pathname || ".") as never}
      search={parseSearch(searchStr) as never}
      {...(hash === undefined ? {} : { hash })}
      {...(replace === undefined ? {} : { replace })}
      {...(scroll === undefined ? {} : { resetScroll: scroll })}
      {...(prefetch === false ? { preload: false } : {})}
      onClick={handleClick}
      {...(rest as object)}
    />
  );
}
