// geist/font/* without Next.js's font loader. Written by the Next.js to TanStack Start codemod:
// src/start/next/fonts.css declares these classes, with the faces from the geist package's own
// font files (or from Google Fonts when the codemod couldn't tell the package has them).
import { nextFont } from "../next/font";

export const GeistSans = nextFont("Geist", { variable: "--font-geist-sans" });

export const GeistMono = nextFont("Geist Mono", { variable: "--font-geist-mono" });
