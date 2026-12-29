import type { Metadata } from 'next'
export const metadata: Metadata = { title: 'Static metadata on dynamic route', referrer: 'no-referrer' }
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  return <main data-case="static-dynamic" data-lookalike="not-a-policy">Synthetic {slug}</main>
}
