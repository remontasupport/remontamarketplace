import { Metadata } from 'next'
import LegalPage, { type LegalItem } from '@/components/legal/LegalPage'

const description = 'The standards of professional behaviour and ethical service delivery expected of every worker engaged with Remonta, incorporating the NDIS Code of Conduct.'

export const metadata: Metadata = {
  title: 'Code of Conduct | Remonta',
  description,
  openGraph: {
    title: 'Code of Conduct | Remonta',
    description,
    url: 'https://www.remontaservices.com.au/code-of-conduct',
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
    title: 'Code of Conduct | Remonta',
    description,
    images: ['/logo/logo-icon-dark.png'],
  },
}

// The Remonta Code of Conduct as supplied (2026-12-08); the signature block of the signed copy is left out.
const codeItems: LegalItem[] = [
  {
    title: 'Purpose',
    unnumbered: true,
    text: [
      'This Code of Conduct applies to all workers engaged with Remonta, including employees, independent contractors, and any personnel engaged by contractors.',
      'Remonta operates as a care services platform and is also a registered provider under the National Disability Insurance Scheme (NDIS). Remonta connects clients and participants with workers and service providers while maintaining strong compliance, safeguarding, and quality assurance frameworks.',
      'This Code of Conduct incorporates and adopts the NDIS Code of Conduct and applies to all NDIS-related services delivered through Remonta.',
      'The purpose of this Code is to:',
    ],
    points: [
      'set clear expectations for professional behaviour and ethical service delivery;',
      'ensure the safety, dignity, and rights of clients and participants; and',
      'meet Remonta’s obligations under the NDIS Practice Standards, applicable laws, and regulatory requirements.',
    ],
    note: 'Compliance with this Code is a condition of engagement and continued participation on the Remonta platform.',
  },
  {
    title: 'NDIS Code of Conduct',
    unnumbered: true,
    text: 'As a registered NDIS provider, Remonta requires all workers to comply with the NDIS Code of Conduct. Workers must:',
    points: [
      'act with respect for individual rights to freedom of expression, self-determination, and decision-making;',
      'respect the privacy of people with disability;',
      'provide supports and services in a safe and competent manner, with care and skill;',
      'act with integrity, honesty, and transparency;',
      'promptly raise and respond to concerns that may impact the quality or safety of supports;',
      'prevent and respond to violence, abuse, neglect, exploitation, and sexual misconduct; and',
      'take all reasonable steps to prevent breaches of this Code.',
    ],
    note: 'Breaches of the NDIS Code of Conduct may result in disciplinary action, termination of engagement, and mandatory reporting to the NDIS Quality and Safeguards Commission where required.',
  },
  {
    title: 'Professionalism',
    text: 'All workers must:',
    points: [
      'perform their duties with integrity, honesty, and professionalism;',
      'communicate respectfully with clients, families, colleagues, and stakeholders;',
      'be punctual, reliable, and provide timely notice if unable to attend or complete scheduled work;',
      'present themselves appropriately for the services provided, including adherence to any identification or branding requirements issued by Remonta.',
    ],
    note: 'Unprofessional conduct may result in suspension, removal from assignments, or termination of engagement.',
  },
  {
    title: 'Respect, Dignity, and Inclusion',
    text: 'Workers must:',
    points: [
      'treat all clients and participants with respect and dignity at all times;',
      'respect cultural, religious, gender, and personal differences;',
      'support participant choice, independence, and control in line with NDIS values;',
      'maintain appropriate professional boundaries.',
    ],
    note: 'Harassment, discrimination, intimidation, or abusive behaviour of any kind will not be tolerated.',
  },
  {
    title: 'Client-Centred Care and Support',
    text: 'Workers must:',
    points: [
      'prioritise the safety, wellbeing, and individual needs of each client or participant;',
      'follow individual support plans, service agreements, and lawful instructions relevant to the assignment;',
      'support participants to actively participate in decisions affecting their care;',
      'deliver services in line with the NDIS Practice Standards and Remonta’s quality expectations.',
    ],
  },
  {
    title: 'Privacy, Confidentiality, and Data Protection',
    text: 'All workers must:',
    points: [
      'maintain strict confidentiality of client, participant, and Company information;',
      'comply with the Privacy Act 1988 (Cth) and Remonta data protection policies;',
      'only access, use, or disclose information where authorised and necessary for service delivery;',
      'securely store and appropriately dispose of records and information.',
    ],
    note: 'Any actual or suspected privacy breach must be reported immediately.',
  },
  {
    title: 'Compliance with Policies, Procedures, and Standards',
    text: 'Workers must comply with all Remonta policies and procedures, including but not limited to:',
    points: [
      'Workplace Health and Safety (WHS): use PPE, follow safety protocols, and maintain equipment;',
      'Incident Management: promptly report incidents, injuries, near misses, and concerns;',
      'Risk Management: identify and mitigate risks to clients, themselves, and others;',
      'Complaints Management: respond appropriately and document complaints in line with policy.',
    ],
    note: 'Workers must comply with all applicable NDIS Practice Standards, including those relating to the rights and responsibilities of participants, safe and effective service delivery, and safeguards and risk controls.',
  },
  {
    title: 'Health and Safety Obligations',
    text: 'All workers are responsible for:',
    points: [
      'taking reasonable care of their own health and safety and that of others;',
      'using and maintaining PPE where required;',
      'ensuring tools and equipment are safe and fit for purpose;',
      'completing Job Safety Analysis (JSA) and Safe Work Method Statements (SWMS) where required.',
    ],
    note: 'Hazards, incidents, or injuries must be reported immediately in accordance with Remonta policies.',
  },
  {
    title: 'Mandatory Checks, Qualifications, and Compliance',
    text: 'All workers must maintain current and valid:',
    points: [
      'NDIS Worker Screening Check (where applicable);',
      'Working with Children Check (where applicable);',
      'National Police Check;',
      'First Aid and CPR certification (where applicable);',
      'relevant qualifications, licences, and training.',
    ],
    note: 'Workers must provide evidence of compliance prior to commencing work and promptly update records when renewed. Failure to maintain compliance may result in suspension or termination.',
  },
  {
    title: 'Training and Continuous Learning',
    text: 'Workers must complete all mandatory training required by Remonta, including:',
    points: [
      'NDIS Worker Orientation Module;',
      'Supporting Effective Communication;',
      'New Worker NDIS Induction Module;',
      'Infection Prevention and Control;',
      'Worker Code of Conduct Module;',
      'Food Safety Training (where applicable).',
    ],
    note: 'Workers are expected to remain up to date with changes to policies, procedures, and NDIS requirements.',
  },
  {
    title: 'Conflict of Interest',
    text: 'Workers must:',
    points: [
      'disclose any actual or potential conflicts of interest;',
      'avoid situations that compromise professional judgment or service quality;',
      'not use their position for personal, financial, or improper gain.',
    ],
    note: 'Conflicts must be reported as soon as identified.',
  },
  {
    title: 'Reporting, Accountability, and Documentation',
    text: 'Workers must accurately and promptly complete all required documentation, including:',
    points: [
      'progress notes;',
      'service delivery logs;',
      'incident reports;',
      'support plan review reports;',
      'risk management plans;',
      'client satisfaction surveys;',
      'capacity building reports.',
    ],
    note: 'Failure to meet reporting obligations may result in delayed payment, suspension, or disciplinary action.',
  },
  {
    title: 'Safeguarding Participants',
    text: 'All workers must:',
    points: [
      'take proactive steps to safeguard participants from abuse, neglect, exploitation, or harm;',
      'maintain professional boundaries at all times;',
      'report safeguarding concerns immediately through appropriate channels.',
    ],
    note: 'Remonta has zero tolerance for abuse, neglect, or exploitation.',
  },
  {
    title: 'Acknowledgment',
    unnumbered: true,
    text: 'All workers must acknowledge that they have read, understood, and agree to comply with this Code of Conduct as a condition of engagement with Remonta.',
  },
]

export default function CodeOfConductPage() {
  return <LegalPage title="Code of Conduct" items={codeItems} />
}
