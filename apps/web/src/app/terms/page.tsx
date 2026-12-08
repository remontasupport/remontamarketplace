import { Metadata } from 'next'
import Link from 'next/link'
import LegalPage, { type LegalItem } from '@/components/legal/LegalPage'

const description = 'The terms that apply when you use the Remonta website and platform as an independent provider, participant, family member, organisation or support coordinator.'

export const metadata: Metadata = {
  title: 'Terms & Conditions | Remonta',
  description,
  openGraph: {
    title: 'Terms & Conditions | Remonta',
    description,
    url: 'https://www.remontaservices.com.au/terms',
    siteName: 'Remonta',
    images: [
      {
        url: '/logo/logo-icon-dark.png',
        width: 500,
        height: 500,
        alt: 'Remonta - NDIS Service Provider Australia',
      },
    ],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Terms & Conditions | Remonta',
    description,
    images: ['/logo/logo-icon-dark.png'],
  },
}

// Written to match the Remonta Platform Provider Agreement (v3): its clause 15 makes providers accept these terms.
const termsItems: LegalItem[] = [
  {
    title: 'About These Terms',
    text: 'These Terms & Conditions ("Terms") are between you and Remonta Group Pty Ltd, trading as Remonta ("Remonta", "we", "us"), of 3 Montrose Place, St Andrews NSW 2566. They apply to everyone who visits the Remonta website or uses the Remonta platform, including participants, their families and representatives, organisations, support coordinators and independent providers. By creating an account or using the platform, you agree to these Terms. If you do not agree, please do not use the platform.',
  },
  {
    title: 'About Remonta',
    text: 'Remonta operates a platform that connects clients, participants, organisations and independent service providers. Remonta is a registered provider under the National Disability Insurance Scheme (NDIS). On the platform, Remonta acts as an intermediary and platform facilitator: providers are independent businesses, and Remonta does not direct, control or supervise how they perform their services. Services offered through the platform may include:',
    points: [
      'home and yard maintenance',
      'cleaning and household services',
      'disability and support services',
      'therapeutic or allied health services',
      'other NDIS and non-NDIS professional services',
    ],
  },
  {
    title: 'Your Account',
    text: 'You must be at least 18 years old to create an account. You must give accurate, current and complete information, keep your login details secure, and tell us promptly if you believe your account has been used without your permission. You are responsible for all activity on your account.',
  },
  {
    title: 'Independent Providers',
    text: 'Providers use the platform as independent contractors operating their own business under an active ABN. Nothing in these Terms creates a relationship of employment, partnership, joint venture or agency between a provider and Remonta. In addition:',
    points: [
      'a provider’s engagement is governed by the Remonta Platform Provider Agreement; if these Terms and that agreement conflict, the agreement prevails;',
      'Remonta does not guarantee any minimum volume of work, and providers are under no obligation to accept any work offered through the platform;',
      'the rate for each service is agreed in a separate service-specific agreement, signed before that service starts, and must be kept confidential;',
      'where a provider is a company, it is fully responsible for every person it engages to deliver services, and these Terms apply to each of them.',
    ],
  },
  {
    title: 'Provider Compliance and Safety',
    text: 'Before providing services, and for as long as they use the platform, providers must hold and keep current the compliance, screening, qualification and insurance requirements for their role, and give Remonta valid evidence of them. Depending on the role, these include:',
    points: [
      'an active ABN and right to work in Australia',
      'a National Police Check and an NDIS Worker Screening Check',
      'a Working With Children Check, where applicable',
      'the platform’s mandatory training, including the NDIS orientation and induction modules',
      'relevant qualifications, registrations and certifications, including First Aid and CPR where applicable',
      'public liability insurance (minimum $10 million) and, for relevant roles, professional indemnity insurance',
    ],
    note: (
      <>
        Where a service is funded or regulated by the NDIS, it must be delivered in accordance with the NDIS Practice
        Standards and the NDIS Code of Conduct, which Remonta&rsquo;s{' '}
        <Link href="/code-of-conduct">Code of Conduct</Link> adopts. Providers are
        solely responsible for workplace health and safety, safe systems of work, appropriate PPE, and the safety of their
        tools and equipment. Remonta may verify documents with the issuing bodies, and may restrict or suspend a profile
        while documents are missing, expired or under review.
      </>
    ),
  },
  {
    title: 'Records, Invoices and Payment',
    text: 'Providers must keep the records the platform requires and submit accurate, timely reports, such as progress notes, service delivery logs, incident reports, job completion forms and, where relevant, safety documentation (JSA and SWMS) and before and after photos. For payments:',
    points: [
      'invoices must follow platform requirements and include the job number, job details and the required reports;',
      'each valid and compliant invoice has a four (4) week processing period for verification, reconciliation and audit, after which it is paid;',
      'payment may be withheld while documentation is incomplete or inaccurate, compliance obligations are not met, or an audit, investigation or dispute is ongoing;',
      'providers are solely responsible for their GST (if registered), income tax, superannuation and business expenses.',
    ],
  },
  {
    title: 'Cancellations by Providers',
    text: 'A provider who cannot attend a service they have accepted must tell Remonta as soon as they know. If a provider cancels with less than two (2) clear business days’ notice and without reasonable cause, Remonta may charge a cancellation fee, or set an equal amount off against payments owed, but only where the service could not be given to another provider and Remonta has incurred a cost or loss as a result. Illness, injury, emergency and other circumstances beyond the provider’s reasonable control are reasonable cause; Remonta may ask for evidence.',
  },
  {
    title: 'Participants, Families, Organisations and Support Coordinators',
    text: 'You are responsible for the accuracy of the information you give about support needs and for the choices you make about the providers you engage. Please tell us as soon as possible about any concern regarding the safety or quality of a service, or any incident involving a participant.',
  },
  {
    title: 'Conduct on the Platform',
    text: 'Everyone using the platform must act professionally, honestly and respectfully. You must not:',
    points: [
      'provide false or misleading information, or impersonate another person;',
      'harass, abuse, threaten or discriminate against anyone;',
      'collect or use another user’s personal information without their consent;',
      'interfere with the security or operation of the platform, or use it for any unlawful purpose.',
    ],
    note: 'Providers must also present professionally when delivering services, meet reasonable branding or identification requirements (which are platform standards only and do not create employment, exclusivity or control), promptly disclose any actual or potential conflict of interest, and not engage in conduct that undermines client trust, the integrity of the platform or Remonta’s relationships.',
  },
  {
    title: 'Non-Circumvention',
    text: 'While they use the platform and for twelve (12) months afterwards, providers must not, without Remonta’s written consent, bypass the platform to work directly with a client introduced by Remonta, or solicit Remonta’s clients, providers or staff. A breach may lead to withheld payments, immediate termination, and claims for injunctive relief and damages.',
  },
  {
    title: 'Your Profile and Content',
    text: 'You are responsible for the information, photos and documents you upload; they must be accurate, lawful and yours to share. You allow Remonta to store and display your profile information and to share it with other users of the platform for matching purposes, as described in our Privacy Policy.',
  },
  {
    title: 'Confidentiality and Privacy',
    text: (
      <>
        Information about Remonta, its clients and participants, and the platform’s operations, pricing and data is
        confidential. You must keep it confidential, including after you stop using the platform, and comply with all
        applicable privacy and data protection laws. We handle personal information in accordance with our{' '}
        <Link href="/policy">Privacy Policy</Link>.
      </>
    ),
  },
  {
    title: 'Suspension and Termination',
    text: 'You may stop using the platform at any time; a provider may end their agreement with fourteen (14) days’ written notice. Remonta may suspend or close an account immediately where the account holder:',
    points: [
      'breaches a material term of these Terms or of their agreement with Remonta;',
      'fails compliance, screening or audit requirements;',
      'poses a risk to clients, participants or the platform; or',
      'engages in misconduct, misrepresentation or fraud.',
    ],
  },
  {
    title: 'Intellectual Property',
    text: 'The Remonta name, logo, website and platform content belong to Remonta or its licensors. You may not copy, modify or distribute them without our written permission.',
  },
  {
    title: 'Liability',
    text: 'We work to keep the platform accurate and available, but we do not guarantee that it will be uninterrupted or error-free. Nothing in these Terms excludes any right you have under the Australian Consumer Law. To the extent permitted by law, Remonta is not liable for any indirect or consequential loss arising from your use of the platform, and neither you nor Remonta is liable for a failure or delay caused by events beyond reasonable control.',
  },
  {
    title: 'Changes to These Terms',
    text: 'Remonta may update these Terms at any time. We will publish the updated Terms on this page with a new effective date and notify registered users of the update. If you continue to use the platform after an update, you accept the updated Terms.',
  },
  {
    title: 'Governing Law',
    text: 'These Terms are governed by the laws of New South Wales, Australia, and you submit to the exclusive jurisdiction of the courts of New South Wales.',
  },
]

export default function TermsPage() {
  return <LegalPage title="Terms & Conditions" effectiveDate="September 28, 2026" items={termsItems} />
}
