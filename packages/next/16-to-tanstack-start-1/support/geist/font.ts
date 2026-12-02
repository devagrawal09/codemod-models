// geist/font/* without Next.js's font loader. Written by the Next.js to TanStack Start codemod:
// src/start/next/fonts.css declares these classes and loads the faces from Google Fonts.
import { nextFont } from "../next/font";

export const GeistSans = nextFont("Geist", { variable: "--font-geist-sans" });

export const GeistMono = nextFont("Geist Mono", { variable: "--font-geist-mono" });
