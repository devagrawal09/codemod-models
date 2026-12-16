// next/error's default error page. Written by the Next.js to TanStack Start codemod.
export default function NextError({ statusCode, title }: { statusCode: number; title?: string }) {
  const message = title ?? (statusCode === 404 ? "This page could not be found." : "An unexpected error has occurred.");
  return (
    <div style={{ fontFamily: "system-ui, sans-serif", height: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
      {statusCode ? <h1 style={{ fontSize: 24, fontWeight: 500, margin: 0 }}>{statusCode}</h1> : null}
      <h2 style={{ fontSize: 14, fontWeight: 400 }}>{message}</h2>
    </div>
  );
}
