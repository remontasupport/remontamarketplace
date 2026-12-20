import Link from 'next/link'
import type { LegalItem } from '@/components/legal/LegalPage'

/**
 * Every terms document on the site, declared once: /terms renders a card per entry, and /terms/[slug] renders
 * the entry. Adding a document is one entry here.
 *
 * The text was split from the single Terms & Conditions page, which was written to match the Remonta Platform
 * Provider Agreement (v3): its clause 15 makes providers accept "the Company's terms and conditions".
 */
export interface TermsDocument {
  slug: string
  title: string
  description: string
  effectiveDate: string
  items: readonly LegalItem[]
}

const EFFECTIVE_DATE = 'September 28, 2026'

export const TERMS_DOCUMENTS: readonly TermsDocument[] = [
  {
    slug: 'platform',
    title: 'Platform Terms',
    description: 'The terms that apply to everyone who uses the Remonta platform: participants, families, organisations, support coordinators and independent providers.',
    effectiveDate: EFFECTIVE_DATE,
    items: [
      {
        title: 'About These Terms',
        text: (
          <>
            These Terms &amp; Conditions (&quot;Terms&quot;) are between you and Remonta Group Pty Ltd, trading as Remonta
            (&quot;Remonta&quot;, &quot;we&quot;, &quot;us&quot;), of 3 Montrose Place, St Andrews NSW 2566. They apply to
            everyone who visits the Remonta website or uses the Remonta platform, including participants, their families and representatives,
            organisations, support coordinators and independent providers. By creating an account or using the platform,
            you agree to these Terms. If you do not agree, please do not use the platform. The terms for your role also
            apply: the <Link href="/terms/support-worker">Support Worker Terms</Link> or
            the <Link href="/terms/client-member">Client Member Terms</Link>.
          </>
        ),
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
        title: 'Conduct on the Platform',
        text: 'Everyone using the platform must act professionally, honestly and respectfully. You must not:',
        points: [
          'provide false or misleading information, or impersonate another person;',
          'harass, abuse, threaten or discriminate against anyone;',
          'collect or use another user’s personal information without their consent;',
          'interfere with the security or operation of the platform, or use it for any unlawful purpose.',
        ],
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
    ],
  },
  {
    slug: 'support-worker',
    title: 'Support Worker Terms',
    description: 'The terms that apply to independent providers who deliver services through the Remonta platform.',
    effectiveDate: EFFECTIVE_DATE,
    items: [
      {
        title: 'About These Terms',
        unnumbered: true,
        text: (
          <>
            These terms apply to independent providers who deliver services through the Remonta platform, in addition to
            the <Link href="/terms/platform">Platform Terms</Link>.
          </>
        ),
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
        title: 'Professional Conduct',
        text: 'Providers must present professionally when delivering services, meet reasonable branding or identification requirements (which are platform standards only and do not create employment, exclusivity or control), promptly disclose any actual or potential conflict of interest, and not engage in conduct that undermines client trust, the integrity of the platform or Remonta’s relationships.',
      },
      {
        title: 'Non-Circumvention',
        text: 'While they use the platform and for twelve (12) months afterwards, providers must not, without Remonta’s written consent, bypass the platform to work directly with a client introduced by Remonta, or solicit Remonta’s clients, providers or staff. A breach may lead to withheld payments, immediate termination, and claims for injunctive relief and damages.',
      },
    ],
  },
  {
    // From the Remonta Services Service Agreement (v3.1), without its fill-in fields, tick boxes and signatures.
    slug: 'client-member',
    title: 'Client Member Terms',
    description: 'The terms of the Remonta Service Agreement for NDIS participants: services, cancellations, payment, price changes and termination.',
    effectiveDate: EFFECTIVE_DATE,
    items: [
      {
        title: 'Purpose of the Service Agreement',
        text: [
          'This Service Agreement outlines the provision of supports funded under the participant’s NDIS plan to achieve their goals.',
          'The parties agree that this Agreement is made in the context of the NDIS, which aims to:',
        ],
        points: [
          'Support the social and economic independence of people with a disability.',
          'Enable participants to exercise choice and control.',
        ],
      },
      {
        title: 'Scope of Services',
        text: 'Remonta will provide the agreed supports in line with the NDIS Support Catalogue. Prices are set in line with the NDIS Pricing Arrangements and Price Limits published by the NDIA, as updated from time to time (NDIS Price Limits), and will not exceed the NDIS Price Limit that applies on the date a support is delivered.',
      },
      {
        title: 'Variation & Additional Services Clause',
        text: [
          'The services listed in this Agreement reflect the supports initially agreed upon between the Participant and Remonta.',
          'From time to time, the Participant (or their representative) may request additional services, extended service hours, or tasks that are not expressly listed in this Agreement.',
          'Where such requests are made, Remonta may provide these additional services subject to availability, operational capacity, and sufficient funding being available in the Participant’s NDIS plan.',
          'Any additional services provided at the Participant’s request will be charged in accordance with the applicable NDIS Pricing Arrangements and will be deemed to form part of this Agreement, unless otherwise agreed in writing.',
          'If a price increase means the Participant’s supports would exceed their plan budget, the Participant may ask Remonta to change their supports or schedule so they stay within budget.',
        ],
      },
      {
        title: 'Ongoing Agreement Clause',
        text: [
          'This Service Agreement will remain in effect beyond the expiry date of the Participant’s current NDIS plan, unless either party provides written notice to vary or terminate the Agreement. It will roll on until significant changes occur that require a formal update.',
          'This is intended to ensure continuity of care and reduce administrative burden for the participant.',
        ],
      },
      {
        title: 'Continuity of Supports During Disruptions/Disasters',
        body: [
          { h: 'Commitment to Service Continuity' },
          { p: 'Remonta is committed to ensuring the continuity of supports for Participants during periods of disruption, including but not limited to natural disasters, pandemics, emergencies, and unforeseen operational interruptions.' },
          { h: 'Alternative Arrangements' },
          { p: 'In the event that services cannot be provided as scheduled due to disruptions or disasters, Remonta will take reasonable steps to:' },
          {
            list: [
              'Notify the Participant and their representatives as soon as possible.',
              'Offer alternative service arrangements, including rescheduling, remote support (if applicable), or temporary alternative service providers.',
              'Prioritize essential services for clients in vulnerable situations.',
            ],
          },
          { h: 'Collaboration with Participants' },
          { p: 'Remonta will work closely with Participants, their families, and support coordinators to develop a Continuity of Support Plan, which may include:' },
          {
            list: [
              'Identifying critical services that must be maintained.',
              'Establishing backup providers or alternative arrangements.',
              'Coordinating with emergency response teams or community resources as necessary.',
            ],
          },
          { h: 'Disaster Preparedness and Response' },
          { p: 'To minimize disruptions, Remonta Services will:' },
          {
            list: [
              'Conduct regular risk assessments to anticipate potential service interruptions.',
              'Train staff on emergency response and disaster management protocols.',
              'Maintain a crisis communication plan to keep Participants informed of service changes.',
            ],
          },
        ],
      },
      {
        title: 'Force Majeure Clause',
        text: [
          'If an event beyond Remonta’s control (e.g., government-imposed restrictions, widespread power outages, natural disasters) leads to a service disruption, supports may be temporarily suspended. Services will resume as soon as it is safe and feasible.',
          'Remonta is not liable for service interruptions due to events outside its control, including natural disasters or emergencies.',
        ],
      },
      {
        title: 'Photo Consent and Use Clause',
        text: <>Remonta may take <strong>before and after photos</strong> of the work or services completed for the purpose of:</>,
        points: [
          'Internal documentation and quality control.',
          'Sharing results on social media or promotional materials without identifying or mentioning the Participant in any way.',
        ],
        body: [
          { h: 'Privacy Protection' },
          {
            list: [
              'No personal information, including the Participant’s name, address, or identifying details, will be shared.',
              'Photos will focus solely on the services provided, such as cleaned areas, modifications, or completed tasks.',
            ],
          },
          { p: 'The Participant chooses in their Service Agreement whether they consent to Remonta taking and using photos as described above.' },
        ],
      },
      {
        title: 'Responsibilities of Remonta',
        text: 'Remonta agrees to:',
        points: [
          'Deliver agreed supports in a timely and professional manner.',
          'Ensure services comply with the NDIS Act 2013, Australian Consumer Law, and all other relevant legislation.',
          'Communicate openly and honestly.',
          'Treat the Participant with dignity and respect.',
          'Maintain privacy and confidentiality of the Participant’s information.',
          'Provide a minimum of 24 hours’ notice for changes to scheduled supports.',
          'Give the Participant at least 14 days’ written notice of any price increase.',
          'Keep accurate records of services delivered.',
          'Act on Participant feedback to improve services.',
        ],
      },
      {
        title: 'Responsibilities of the Participant',
        text: 'The Participant agrees to:',
        points: [
          'Provide accurate information about their needs and preferences.',
          'Treat staff with courtesy and respect.',
          'Notify Remonta promptly of any schedule changes or cancellations.',
          'Ensure sufficient funds are available in their NDIS plan for requested supports.',
          'Pay invoices by their due date.',
          'Inform Remonta if their NDIS plan changes, is suspended, or replaced.',
        ],
      },
      {
        title: 'Cancellation Policy',
        text: 'The Participant is requested to provide advance notice for cancellations in line with applicable NDIS guidelines and industry standards, as follows:',
        points: [
          <>For Disability Support Work (core supports), at least <strong>7 clear days (168 hours)</strong> notice is required;</>,
          <>For all other services, at least <strong>2 clear business days (approximately 48 hours)</strong> notice is required.</>,
        ],
        body: [
          { p: 'Where a cancellation occurs within the applicable short notice period:' },
          {
            list: [
              'The scheduled service may be charged in full;',
              'Charges will be applied in accordance with the NDIS Pricing Arrangements.',
            ],
          },
          { p: 'A cancellation fee will only be charged where:' },
          {
            list: [
              'The service could not be reallocated; and',
              'Remonta has incurred a cost as a result of the cancellation.',
            ],
          },
          { p: 'The participant’s non-attendance or inability to access the service location at the scheduled time may be treated as a short-notice cancellation. Remonta may waive cancellation fees at its discretion.' },
        ],
      },
      {
        title: 'Short-Notice Bookings',
        text: 'Bookings requested with less than 24 hours’ notice are subject to availability and may incur additional charges where permitted under the NDIS Pricing Arrangements and Price Limits. Any such charges will not exceed the applicable NDIS Price Limit. When possible, participants are encouraged to provide as much notice as possible to ensure service delivery.',
      },
      {
        title: 'Payment Terms',
        text: 'The Participant agrees to one of the following payment methods:',
        points: [
          'Direct debit from their NDIS plan as per this agreement.',
          'Invoicing, to be paid within 7 days of issue.',
        ],
        body: [
          { h: 'Price Changes' },
          {
            list: [
              'When the NDIS Price Limits change, Remonta may increase its prices up to the new limit, from the later of the date the new limit takes effect or the date in Remonta’s notice.',
              'Remonta will give the Participant (or their nominee) at least 14 days’ written notice of any price increase, or as much notice as practicable if the NDIA gives less. The notice will state the supports affected, the old and new prices, and the start date.',
              'If an NDIS Price Limit falls below Remonta’s price, Remonta will reduce its price to that limit from its effective date.',
              'Price increases will never be applied retrospectively.',
              'For agency-managed supports, the Participant must approve any required service booking changes before the new price is charged. Self-managed and plan-managed funding follow the same rules.',
              'If the Participant does not agree to a price increase, they may change their supports (see Variation & Additional Services Clause) or end this Agreement (see Termination).',
            ],
          },
          { h: 'Overdue Payments' },
          { p: 'If an invoice remains unpaid 14 days after its due date, Remonta may suspend services, with at least 24 hours’ written notice to the Participant (or their nominee), until the amount is paid or a payment plan is agreed. A suspension does not end this Agreement, and:' },
          {
            list: [
              'supports not delivered during a suspension will not be charged, including as cancellations;',
              'amounts under dispute (see Dispute Resolution) will not be treated as overdue; and',
              'where the Participant may be at risk, Remonta will help arrange alternative supports.',
            ],
          },
        ],
      },
      {
        title: 'Securing of Funds',
        text: [
          'Securing funding ensures the supports set out in this Agreement can be delivered without interruption and that neither party is left with unfunded services.',
          'The Participant agrees to secure funding from their NDIS plan in line with the Scope of Services set out in this Agreement, and to maintain that funding for the term of this Agreement. If funding is not secured, or is later withdrawn, Remonta may suspend or vary the affected services.',
        ],
      },
      {
        title: 'Changes to Secured Funding',
        text: 'If the Participant needs to release, reduce, or reallocate any part of the secured funding, they will give Remonta at least 7 days’ written notice before doing so. Remonta will acknowledge in writing within 2 business days and confirm which supports are affected and whether the Scope of Services needs to be varied. Supports already scheduled within that period remain payable in accordance with this Agreement.',
      },
      {
        title: 'Privacy and Confidentiality',
        text: 'Remonta will handle all personal information in compliance with the Privacy Act 1988 and NDIS rules. Information will only be shared with authorized individuals for service delivery and as required by law.',
      },
      {
        title: 'Dispute Resolution',
        text: 'If the Participant has any concerns about the services, they should contact Remonta directly. If unresolved, complaints can be directed to the NDIS Commission via:',
        points: [
          'Phone: 1800 035 544',
          'Online: NDIS Commission Complaints Form',
        ],
      },
      {
        title: 'Termination',
        text: [
          'Either party may terminate this agreement with 14 days’ written notice. Termination without notice is allowed for serious breaches of agreement.',
          'If the Participant does not agree to a price increase, they may end this Agreement, or the affected supports, by written notice before the increase starts or within 14 days of receiving Remonta’s notice. In that case, the 14 days’ notice above does not apply, no termination or cancellation fee is payable, and the previous price applies until the Agreement or affected supports end.',
        ],
      },
      {
        title: 'Terms and Conditions',
        text: [
          'The Participant accepts Remonta’s terms and conditions as in force at the commencement of this Agreement.',
          'Remonta reserves the right to update its terms and conditions at any time, except that prices may only be changed as set out in the Payment Terms.',
          'Remonta will notify the Participant of any such updates.',
        ],
      },
      {
        title: 'Insurance',
        text: 'Remonta maintains comprehensive insurance, including Public Liability, Professional Indemnity, and Workers’ Compensation.',
      },
      {
        title: 'Feedback and Service Monitoring',
        text: 'The Participant agrees that service quality may be monitored, and feedback is encouraged to improve the Participant’s experience.',
      },
    ],
  },
]

export function findTermsDocument(slug: string): TermsDocument | undefined {
  return TERMS_DOCUMENTS.find((document) => document.slug === slug)
}
