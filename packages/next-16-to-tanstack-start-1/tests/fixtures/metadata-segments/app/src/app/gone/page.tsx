import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Gone", description: "Gone description", openGraph: { title: "Gone card" } };

export default async function Gone() {
  notFound();
}
