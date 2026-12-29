import type { ReactNode } from "react";

export const metadata = { title: { default: "Docs", template: "%s · Docs" }, description: "Docs description" };

export default function DocsLayout({ children }: { children: ReactNode }) {
  return <section>{children}</section>;
}
