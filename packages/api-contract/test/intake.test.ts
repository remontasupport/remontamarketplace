// client-intake U1: the public intake entry.
import { INTAKE_CONSENT_WORDING_VERSION } from '@remonta/schemas/schema/clientIntakeSchema'
import { describe, expect, it } from 'vitest'
import publicEndpoints from '../public-endpoints.json'
import { checkContracts, contracts, intakeContract, type PublicEndpoint } from '../src'

describe('the intake contract', () => {
  const entry = intakeContract.entries.submitClientIntake

  it('is a public POST behind reCAPTCHA, per-IP and global limits, a small body and an audit row', () => {
    expect(entry.method).toBe('POST')
    expect(entry.path).toBe('/v1/intakes/client')
    expect(entry.meta).toMatchObject({
      access: 'public',
      bot: { captcha: { action: 'client_intake' } },
      rateLimit: [
        { per: 'ip', limit: 5, window: '1h' },
        { per: 'global', limit: 300, window: '1h' },
      ],
      maxBodyKb: 8,
      audit: 'CLIENT_INTAKE_RECEIVED',
    })
    expect((publicEndpoints as PublicEndpoint[]).some((p) => p.route === 'POST /v1/intakes/client')).toBe(true)
    expect(checkContracts(contracts, publicEndpoints as PublicEndpoint[])).toEqual([])
  })

  it('takes the form plus the token, and nothing else', () => {
    const body = {
      submittedBy: 'SELF',
      firstName: 'Mary',
      lastName: 'Lee',
      email: 'mary@example.test',
      mobile: '0412345678',
      localityId: 1,
      services: ['support-worker'],
      fundingType: 'PRIVATE',
      startTiming: 'EXPLORING',
      consentContact: true,
      consentWordingVersion: INTAKE_CONSENT_WORDING_VERSION,
      captchaToken: 't',
    }
    const schema = entry.body!.schema
    expect(schema.safeParse(body).success).toBe(true)
    expect(schema.safeParse({ ...body, dateOfBirth: '2000-01-01' }).success).toBe(false)
  })
})
