"use client";

// next/script as a script element the browser loads once. Written by the Next.js to TanStack Start codemod.
import { useEffect, useRef, type ScriptHTMLAttributes } from "react";

export interface ScriptProps extends Omit<ScriptHTMLAttributes<HTMLScriptElement>, "onLoad" | "onError"> {
  strategy?: "beforeInteractive" | "afterInteractive" | "lazyOnload" | "worker";
  onLoad?: (event: Event) => void;
  onReady?: () => void;
  onError?: (event: Event | string) => void;
}

const loaded = new Set<string>();

export default function Script(props: ScriptProps) {
  // Load once per mount, like next/script: the effect reads the props the component mounted with.
  const mounted = useRef(props);
  useEffect(() => {
    const { src, id, strategy = "afterInteractive", onLoad, onReady, onError, children, dangerouslySetInnerHTML, ...rest } = mounted.current;
    const key = src ?? id;
    if (key && loaded.has(key)) {
      onReady?.();
      return;
    }
    const start = () => {
      const script = document.createElement("script");
      for (const [name, value] of Object.entries(rest)) if (value !== undefined && value !== false) script.setAttribute(name === "className" ? "class" : name, String(value));
      if (id) script.id = id;
      if (src) script.src = src;
      const inline = dangerouslySetInnerHTML?.__html ?? (typeof children === "string" ? children : undefined);
      if (inline) script.textContent = htmlText(inline);
      script.addEventListener("load", (event) => {
        if (key) loaded.add(key);
        onLoad?.(event);
        onReady?.();
      });
      script.addEventListener("error", (event) => onError?.(event));
      document.body.appendChild(script);
      if (!src) {
        if (key) loaded.add(key);
        onReady?.();
      }
    };
    if (strategy === "lazyOnload" && "requestIdleCallback" in window) window.requestIdleCallback(start);
    else start();
  }, []);
  return null;
}

/** Trusted Types' TrustedHTML stringifies to its HTML; React types it as an empty interface. */
function htmlText(html: string | TrustedHTML): string {
  return typeof html === "string" ? html : (html as { toString(): string }).toString();
}
