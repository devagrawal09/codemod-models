// The page Next.js shows for a 404 when the app has no not-found file. Written by the Next.js to TanStack Start codemod.
import { useMatches } from "@tanstack/react-router";
import type { CSSProperties } from "react";

const fontFamily = 'system-ui,"Segoe UI",Roboto,Helvetica,Arial,sans-serif,"Apple Color Emoji","Segoe UI Emoji"';
const styles = {
  page: { fontFamily, height: "100vh", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" },
  status: { display: "inline-block", margin: "0 20px 0 0", padding: "0 23px 0 0", fontSize: 24, fontWeight: 500, verticalAlign: "top", lineHeight: "49px" },
  text: { display: "inline-block" },
  message: { fontSize: 14, fontWeight: 400, lineHeight: "49px", margin: 0 },
} satisfies Record<string, CSSProperties>;
const css =
  "body{color:#000;background:#fff;margin:0}.next-error-h1{border-right:1px solid rgba(0,0,0,.3)}@media (prefers-color-scheme:dark){body{color:#fff;background:#000}.next-error-h1{border-right:1px solid rgba(255,255,255,.3)}}";

export default function DefaultNotFound() {
  // Like HeadContent, don't read head tags below the match that presents this
  // 404: a skipped layout can still have cached metadata on client navigation.
  const titled = useMatches({ select: (matches) => {
    for (const match of matches) {
      if (match.meta?.some((tag) => tag && "title" in tag && tag.title)) return true;
      if (match._notFound || match.status !== "success") break;
    }
    return false;
  } });
  return (
    <>
      {titled ? null : <title>404: This page could not be found.</title>}
      <div style={styles.page}>
        <div>
          <style>{css}</style>
          <h1 className="next-error-h1" style={styles.status}>404</h1>
          <div style={styles.text}>
            <h2 style={styles.message}>This page could not be found.</h2>
          </div>
        </div>
      </div>
    </>
  );
}
