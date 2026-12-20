import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import Link from 'next/link'
import Footer from '@/components/ui/layout/Footer'
import '@/styles/policy.css'

/** One block of a section's body: a paragraph, a bulleted list, or a sub-heading. */
export type LegalBlock = { p: ReactNode } | { list: readonly ReactNode[] } | { h: string }

export interface LegalItem {
  title: string
  /** One paragraph, or several. */
  text?: ReactNode | readonly ReactNode[]
  /** A bulleted list under the text. */
  points?: readonly ReactNode[]
  /** A paragraph after the list. */
  note?: ReactNode
  /** Further paragraphs, lists and sub-headings, in order, after the note: for a section with more than one list. */
  body?: readonly LegalBlock[]
  /** Shown without a number (a preamble or a closing section). */
  unnumbered?: boolean
}

function Block({ block }: { block: LegalBlock }) {
  if ('h' in block) return <h3 className="policy-item-subtitle">{block.h}</h3>
  if ('list' in block) return <ul className="policy-item-list">{block.list.map((point, j) => <li key={j}>{point}</li>)}</ul>
  return <p className="policy-item-text policy-item-note">{block.p}</p>
}

const SITE_URL = 'https://www.remontaservices.com.au'

/** The metadata of a legal page: its title, description and the link preview. */
export function legalMetadata(title: string, description: string, path: string): Metadata {
  const fullTitle = `${title} | Remonta`
  return {
    title: fullTitle,
    description,
    openGraph: {
      title: fullTitle,
      description,
      url: `${SITE_URL}${path}`,
      siteName: 'Remonta',
      images: [{ url: '/logo/logo-icon-dark.png', width: 500, height: 500, alt: 'Remonta - NDIS Service Provider Australia' }],
      type: 'website',
    },
    twitter: { card: 'summary_large_image', title: fullTitle, description, images: ['/logo/logo-icon-dark.png'] },
  }
}

interface LegalLayoutProps {
  title: string
  effectiveDate?: string
  /** A link above the title, back to the page that lists this one. */
  back?: { href: string; label: string }
  children: ReactNode
}

/** The frame of every legal page: the title, the content, the footer. */
export function LegalLayout({ title, effectiveDate, back, children }: LegalLayoutProps) {
  return (
    <div className="min-h-screen bg-white">
      <section className="policy-section">
        <div className="policy-container">
          <div className="policy-page-header">
            {back && <Link href={back.href} className="policy-back-link">&larr; {back.label}</Link>}
            <h1 className="policy-page-title">{title}</h1>
            {effectiveDate && <p className="policy-effective-date">Effective Date: {effectiveDate}</p>}
          </div>
          {children}
        </div>
      </section>

      <Footer />
    </div>
  )
}

interface LegalPageProps extends Omit<LegalLayoutProps, 'children'> {
  items: readonly LegalItem[]
}

/** The marketing site's legal pages (Privacy Policy, the terms documents, Code of Conduct). */
export default function LegalPage({ items, ...layout }: LegalPageProps) {
  let number = 0
  return (
    <LegalLayout {...layout}>
      <div className="policy-content">
        {items.map((item) => {
          const paragraphs = item.text === undefined ? [] : Array.isArray(item.text) ? item.text : [item.text]
          return (
            <div key={item.title} className="policy-item">
              <h2 className="policy-item-title">{item.unnumbered ? item.title : `${++number}. ${item.title}`}</h2>
              {paragraphs.map((paragraph, j) => (
                <p key={j} className={j ? 'policy-item-text policy-item-note' : 'policy-item-text'}>{paragraph}</p>
              ))}
              {item.points && (
                <ul className="policy-item-list">
                  {item.points.map((point, j) => <li key={j}>{point}</li>)}
                </ul>
              )}
              {item.note && <p className="policy-item-text policy-item-note">{item.note}</p>}
              {item.body?.map((block, j) => <Block key={j} block={block} />)}
            </div>
          )
        })}
      </div>
    </LegalLayout>
  )
}
