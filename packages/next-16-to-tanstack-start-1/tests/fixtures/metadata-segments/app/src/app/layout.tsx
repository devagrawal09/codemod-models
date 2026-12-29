import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  metadataBase: new URL("https://fixture.test"),
  title: { default: "Fixture", template: "%s | Fixture" },
  description: "Root description",
  alternates: { canonical: "./" },
  openGraph: { url: "./", siteName: "Fixture" },
  robots: { index: false, follow: false },
  referrer: "same-origin",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
