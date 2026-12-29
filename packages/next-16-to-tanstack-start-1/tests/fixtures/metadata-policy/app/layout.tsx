import type { Metadata, Viewport } from 'next'
export const metadata: Metadata = {
  title: 'Synthetic root', referrer: 'origin',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false, 'max-snippet': 10 } },
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1 }
export default function Layout({ children }: Readonly<{children: React.ReactNode}>) { return <html lang="en"><body>{children}</body></html> }
