import Link from 'next/link'
import { LegalLayout, legalMetadata } from '@/components/legal/LegalPage'
import { TERMS_DOCUMENTS } from './documents'

export const metadata = legalMetadata(
  'Terms & Conditions',
  'The terms that apply when you use the Remonta platform as a support worker or client member.',
  '/terms',
)

/** A card per terms document. */
export default function TermsPage() {
  return (
    <LegalLayout title="Terms & Conditions">
      <section>
        <h2 className="terms-group-title">Terms of use</h2>
        <div className="terms-cards">
          {TERMS_DOCUMENTS.map((document) => (
            <Link key={document.slug} href={`/terms/${document.slug}`} className="terms-card">
              <span className="terms-card-title">{document.title}</span>
            </Link>
          ))}
        </div>
      </section>
    </LegalLayout>
  )
}
