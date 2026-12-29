import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Own",
  robots: { index: true },
  alternates: { canonical: "./", languages: { fr: "./fr", de: new URL("https://de.fixture.test") } },
};

export default function Own() {
  return <h1>Own</h1>;
}
