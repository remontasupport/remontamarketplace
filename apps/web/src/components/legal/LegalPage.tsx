import type { ReactNode } from 'react'
import Footer from '@/components/ui/layout/Footer'
import '@/styles/policy.css'

export interface LegalItem {
  title: string
  /** One paragraph, or several. */
  text: ReactNode | readonly ReactNode[]
  /** A bulleted list under the text. */
  points?: readonly ReactNode[]
  /** A paragraph after the list. */
  note?: ReactNode
  /** Shown without a number (a preamble or a closing section). */
  unnumbered?: boolean
}

interface LegalPageProps {
  title: string
  effectiveDate?: string
  items: readonly LegalItem[]
}

/** The marketing site's legal pages (Privacy Policy, Terms & Conditions, Code of Conduct). */
export default function LegalPage({ title, effectiveDate, items }: LegalPageProps) {
  let number = 0
  return (
    <div className="min-h-screen bg-white">
      <section className="policy-section">
        <div className="policy-container">
          <div className="policy-page-header">
            <h1 className="policy-page-title">{title}</h1>
            {effectiveDate && <p className="policy-effective-date">Effective Date: {effectiveDate}</p>}
          </div>

          <div className="policy-content">
            {items.map((item) => {
              const paragraphs = Array.isArray(item.text) ? item.text : [item.text]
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
                </div>
              )
            })}
          </div>
        </div>
      </section>

      <Footer />
    </div>
  )
}
