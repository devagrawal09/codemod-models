import type { Metadata, Viewport } from 'next'
type Props = { params: Promise<{ case: string }> }
// Lookalikes intentionally stay ordinary application data.
const lookalikes = { referrer: 'not-a-policy', robots: { index: 'ordinary-data' }, viewport: 'not metadata' }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { case: name } = await params
  if (name === 'page-referrer') return { title: 'Page referrer', referrer: 'no-referrer' }
  if (name === 'override') return { robots: { index: true, follow: true, googleBot: { index: true, follow: false, 'max-snippet': 25 } }, referrer: 'same-origin' }
  if (name === 'reset') return { robots: null, referrer: null }
  if (name === 'async') { await Promise.resolve(); return { referrer: 'strict-origin', robots: { index: false, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large' } } } }
  return { title: 'Inherited defaults' }
}
export async function generateViewport({ params }: Props): Promise<Viewport> {
  const { case: name } = await params
  await Promise.resolve()
  return name === 'async' ? { width: 640, initialScale: 2, themeColor: '#123456' } : { width: 'device-width', initialScale: 1 }
}
export default async function Page({ params }: Props) {
  const { case: name } = await params
  return <main data-case={name} data-lookalike={lookalikes.referrer}>Synthetic {name}</main>
}
