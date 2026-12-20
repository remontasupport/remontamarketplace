import { notFound } from 'next/navigation'
import LegalPage, { legalMetadata } from '@/components/legal/LegalPage'
import { TERMS_DOCUMENTS, findTermsDocument } from '../documents'

interface Props {
  params: Promise<{ slug: string }>
}

/** Only the declared documents exist; any other /terms/<x> is a 404. */
export const dynamicParams = false

export function generateStaticParams() {
  return TERMS_DOCUMENTS.map(({ slug }) => ({ slug }))
}

export async function generateMetadata({ params }: Props) {
  const document = findTermsDocument((await params).slug)
  return document ? legalMetadata(document.title, document.description, `/terms/${document.slug}`) : {}
}

export default async function TermsDocumentPage({ params }: Props) {
  const document = findTermsDocument((await params).slug)
  if (!document) notFound()
  return (
    <LegalPage
      title={document.title}
      effectiveDate={document.effectiveDate}
      back={{ href: '/terms', label: 'All terms' }}
      items={document.items}
    />
  )
}
