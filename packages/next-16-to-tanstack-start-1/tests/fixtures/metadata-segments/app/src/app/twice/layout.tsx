import type { ReactNode } from "react";

export const metadata = { title: { default: "Twice", template: "%s then %s" } };

export default function TwiceLayout({ children }: { children: ReactNode }) {
  return <section>{children}</section>;
}
