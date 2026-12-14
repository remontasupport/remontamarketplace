import { describe, expect, it } from 'vitest'
import { ConfigError, loadConfig } from '../src/config/config'

const complete = {
  AUTH_DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  CORS_ORIGINS: 'http://localhost:3000, https://app.remontaservices.com.au',
  RECAPTCHA_SECRET_KEY: '6LcSECRETsecretSECRETsecret',
  RECAPTCHA_ALLOWED_HOSTNAMES: 'localhost,app.remontaservices.com.au',
  RESEND_API_KEY: 're_SECRETsecret',
  N8N_REGISTRATION_WEBHOOK_URL: 'https://n8n.example.test/webhook/a',
  IP_HASH_SECRET: 'x'.repeat(32),
  API_TOKEN_SECRET: 'y'.repeat(32),
  EMAIL_FROM: 'Remonta <noreply@remontaservices.com.au>',
  APP_BASE_URL: 'https://app.remontaservices.com.au',
  PHOTO_BUCKET: 'remonta-api-photos-staging',
  PHOTO_PUBLIC_BASE_URL: 'https://storage.googleapis.com/remonta-api-photos-staging',
  BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_token_000000',
}

function problems(env: Record<string, string | undefined>): string[] {
  try {
    loadConfig(env)
  } catch (e) {
    if (e instanceof ConfigError) return e.problems
    throw e
  }
  return []
}

describe('loadConfig', () => {
  it('accepts a complete environment and derives the outbound allow-list', () => {
    const c = loadConfig(complete)
    expect(c.CORS_ORIGINS).toEqual(['http://localhost:3000', 'https://app.remontaservices.com.au'])
    expect(c.outboundHosts).toEqual(['www.google.com', 'api.resend.com', 'api.pwnedpasswords.com', 'n8n.example.test'])
    expect(c.requireHttps).toBe(false)
    expect(loadConfig({ ...complete, NODE_ENV: 'production' }).requireHttps).toBe(true)
  })

  it.each(['AUTH_DATABASE_URL', 'CORS_ORIGINS', 'RECAPTCHA_SECRET_KEY', 'RECAPTCHA_ALLOWED_HOSTNAMES', 'RESEND_API_KEY', 'IP_HASH_SECRET', 'API_TOKEN_SECRET', 'PHOTO_BUCKET', 'PHOTO_PUBLIC_BASE_URL'])(
    'refuses to start without %s -- and a blank value counts as missing',
    (key) => {
      expect(problems({ ...complete, [key]: undefined }).join()).toContain(key)
      expect(problems({ ...complete, [key]: '   ' }).join()).toContain(key)
    },
  )

  it('accepts one wildcard label for staging (Vercel previews), and nothing looser', () => {
    const staging = loadConfig({ ...complete, CORS_ORIGINS: 'https://*.vercel.app', RECAPTCHA_ALLOWED_HOSTNAMES: '*.vercel.app' })
    expect(staging.CORS_ORIGINS).toEqual(['https://*.vercel.app'])
    expect(staging.RECAPTCHA_ALLOWED_HOSTNAMES).toEqual(['*.vercel.app'])
    for (const bad of ['https://*.app', 'https://**.vercel.app', 'https://a.*.vercel.app', 'http://*.vercel.app', 'https://*.vercel.app:443']) {
      expect(problems({ ...complete, CORS_ORIGINS: bad }), bad).not.toEqual([])
    }
    for (const bad of ['*', '*.app', 'a.*.vercel.app', '*.*.vercel.app']) {
      expect(problems({ ...complete, RECAPTCHA_ALLOWED_HOSTNAMES: bad }), bad).not.toEqual([])
    }
  })

  it.each([
    ['a wildcard origin', { CORS_ORIGINS: '*' }],
    ['a plain-http public origin', { CORS_ORIGINS: 'http://app.remontaservices.com.au' }],
    ['an origin with a path', { CORS_ORIGINS: 'https://app.example.com/x' }],
    ['an http webhook', { N8N_REGISTRATION_WEBHOOK_URL: 'http://n8n.example.test/b' }],
    ['an http service request webhook', { N8N_SERVICE_REQUEST_WEBHOOK_URL: 'http://n8n.example.test/c' }],
    ['an http worker profile webhook', { N8N_WORKER_PROFILE_WEBHOOK_URL: 'http://n8n.example.test/d' }],
    ['a non-postgres database URL', { AUTH_DATABASE_URL: 'mysql://x' }],
    ['a score outside 0..1', { RECAPTCHA_MIN_SCORE: '2' }],
  ])('refuses %s', (_label, patch) => {
    expect(problems({ ...complete, ...patch })).not.toEqual([])
  })

  it('does not require the n8n URLs while the CRM notification is deferred', () => {
    expect(problems({ ...complete, N8N_REGISTRATION_WEBHOOK_URL: undefined })).toEqual([])
    expect(loadConfig({ ...complete, N8N_REGISTRATION_WEBHOOK_URL: undefined }).outboundHosts).not.toContain('n8n.example.test')
  })

  it('admin-clients: the service request webhook is optional, `off` means none, and a URL joins the outbound hosts', () => {
    expect(loadConfig({ ...complete, N8N_SERVICE_REQUEST_WEBHOOK_URL: 'off' }).N8N_SERVICE_REQUEST_WEBHOOK_URL).toBeUndefined()
    const on = loadConfig({ ...complete, N8N_REGISTRATION_WEBHOOK_URL: undefined, N8N_SERVICE_REQUEST_WEBHOOK_URL: 'https://flows.example.test/webhook/sr' })
    expect(on.N8N_SERVICE_REQUEST_WEBHOOK_URL).toBe('https://flows.example.test/webhook/sr')
    expect(on.outboundHosts).toContain('flows.example.test')
  })

  it('worker-zoho-sync: the worker profile webhook is optional, `off` means none, and a URL joins the outbound hosts', () => {
    expect(loadConfig({ ...complete, N8N_WORKER_PROFILE_WEBHOOK_URL: 'off' }).N8N_WORKER_PROFILE_WEBHOOK_URL).toBeUndefined()
    const on = loadConfig({ ...complete, N8N_REGISTRATION_WEBHOOK_URL: undefined, N8N_WORKER_PROFILE_WEBHOOK_URL: 'https://zoho-flows.example.test/webhook/wp' })
    expect(on.N8N_WORKER_PROFILE_WEBHOOK_URL).toBe('https://zoho-flows.example.test/webhook/wp')
    expect(on.outboundHosts).toContain('zoho-flows.example.test')
  })

  it('apply-profile-image: the job apply webhook is optional, `off` means none, a URL joins the outbound hosts; retention reports by default', () => {
    const off = loadConfig({ ...complete, N8N_JOB_APPLY_WEBHOOK_URL: 'off' })
    expect(off.N8N_JOB_APPLY_WEBHOOK_URL).toBeUndefined()
    expect(off.APPLICATION_IMAGE_RETENTION).toBe('report')
    expect(off.JOB_APPLY_WEBHOOK_CONCURRENCY).toBe(4)
    const on = loadConfig({ ...complete, N8N_REGISTRATION_WEBHOOK_URL: undefined, N8N_JOB_APPLY_WEBHOOK_URL: 'https://apply-flows.example.test/webhook/a' })
    expect(on.outboundHosts).toContain('apply-flows.example.test')
    expect(problems({ ...complete, N8N_JOB_APPLY_WEBHOOK_URL: 'http://apply-flows.example.test/webhook/a' }).join()).toContain('N8N_JOB_APPLY_WEBHOOK_URL')
  })

  it('document-expiry: off by default; report or apply needs the Claude key; `off` is no key', () => {
    const def = loadConfig(complete)
    expect(def.EXPIRY_EXTRACTION).toBe('off')
    expect(def.EXPIRY_EXTRACTION_DAILY_CAP).toBe(300)
    expect(def.EXPIRY_EXTRACTION_CONCURRENCY).toBe(2)
    expect(loadConfig({ ...complete, ANTHROPIC_API_KEY: 'off' }).ANTHROPIC_API_KEY).toBeUndefined()
    expect(problems({ ...complete, EXPIRY_EXTRACTION: 'report' }).join()).toContain('ANTHROPIC_API_KEY')
    expect(problems({ ...complete, EXPIRY_EXTRACTION: 'apply', ANTHROPIC_API_KEY: 'off' }).join()).toContain('ANTHROPIC_API_KEY')
    expect(loadConfig({ ...complete, EXPIRY_EXTRACTION: 'report', ANTHROPIC_API_KEY: 'sk-ant-test-0000000000000' }).EXPIRY_EXTRACTION).toBe('report')
    expect(problems({ ...complete, EXPIRY_EXTRACTION: 'always' }).join()).toContain('EXPIRY_EXTRACTION')
  })

  it('names the photo bucket per stage and needs the Blob token (the clean copies live in Blob)', () => {
    expect(problems({ ...complete, BLOB_READ_WRITE_TOKEN: undefined }).join()).toContain('BLOB_READ_WRITE_TOKEN')
    expect(problems({ ...complete, PHOTO_BUCKET: 'Not A Bucket' }).join()).toContain('PHOTO_BUCKET')
    expect(problems({ ...complete, PHOTO_PUBLIC_BASE_URL: 'http://storage.googleapis.com/b' }).join()).toContain('PHOTO_PUBLIC_BASE_URL')
    const local = loadConfig({ ...complete, PHOTO_PUBLIC_BASE_URL: 'http://localhost:4443/test-photos', GCS_API_ENDPOINT: 'http://localhost:4443' })
    expect([local.GCS_API_ENDPOINT, local.GCS_TIMEOUT_MS, local.PHOTO_PROCESS_CONCURRENCY]).toEqual(['http://localhost:4443', 5000, 2])
    // A fake storage server never reaches production.
    expect(problems({ ...complete, NODE_ENV: 'production', GCS_API_ENDPOINT: 'http://localhost:4443' }).join()).toContain('GCS_API_ENDPOINT')
  })

  it('the api token secret is required; the previous one is optional, but never short (U1)', () => {
    expect(problems({ ...complete, API_TOKEN_SECRET: 'short' }).join()).toContain('API_TOKEN_SECRET')
    expect(problems({ ...complete, API_TOKEN_SECRET_PREVIOUS: 'z'.repeat(32) })).toEqual([])
    expect(problems({ ...complete, API_TOKEN_SECRET_PREVIOUS: 'short' }).join()).toContain('API_TOKEN_SECRET_PREVIOUS')
  })

  it('never echoes a value in its errors (P6)', () => {
    const msg = problems({ ...complete, RECAPTCHA_SECRET_KEY: 'short-SEKRET', AUTH_DATABASE_URL: 'mysql://admin:TOPSECRET@db' }).join('\n')
    expect(msg).toContain('RECAPTCHA_SECRET_KEY')
    expect(msg).not.toMatch(/SEKRET|TOPSECRET/)
  })
})

describe('RATE_LIMIT_EXEMPT_IPS (U1 worker-area, staging drills only)', () => {
  it('is empty by default, parses a list of IPs, and refuses anything that is not an IP', () => {
    expect(loadConfig(complete).rateLimitExemptIps.size).toBe(0)
    const set = loadConfig({ ...complete, RATE_LIMIT_EXEMPT_IPS: '203.0.113.7, 2001:db8::1' }).rateLimitExemptIps
    expect([...set]).toEqual(['203.0.113.7', '2001:db8::1'])
    expect(() => loadConfig({ ...complete, RATE_LIMIT_EXEMPT_IPS: 'office' })).toThrow(ConfigError)
    expect(() => loadConfig({ ...complete, RATE_LIMIT_EXEMPT_IPS: '*' })).toThrow(/RATE_LIMIT_EXEMPT_IPS/)
  })

  it('EMAIL_MODE=log is local only: refused in production and on Cloud Run (K_SERVICE)', () => {
    expect(loadConfig(complete).EMAIL_MODE).toBe('resend')
    expect(loadConfig({ ...complete, EMAIL_MODE: 'log' }).EMAIL_MODE).toBe('log')
    expect(problems({ ...complete, EMAIL_MODE: 'log', NODE_ENV: 'production' })).toEqual(['EMAIL_MODE: log is for local development only (not production, not Cloud Run)'])
    expect(problems({ ...complete, EMAIL_MODE: 'log', K_SERVICE: 'remonta-api-staging' })).toEqual(['EMAIL_MODE: log is for local development only (not production, not Cloud Run)'])
    expect(problems({ ...complete, EMAIL_MODE: 'smtp' })[0]).toMatch(/^EMAIL_MODE:/)
  })
})

describe('COMPLETION_MODEL (onboarding-tour C1, CP1, CT5)', () => {
  it('defaults to legacy; accepts legacy and groups', () => {
    expect(loadConfig({ ...complete, COMPLETION_MODEL: undefined }).COMPLETION_MODEL).toBe('legacy')
    expect(loadConfig({ ...complete, COMPLETION_MODEL: 'groups' }).COMPLETION_MODEL).toBe('groups')
    expect(loadConfig(complete).COMPLETION_SYNC_INTERVAL_MS).toBe(300_000)
  })
  it('refuses anything else, so a misspelt switch stops the service from booting', () => {
    for (const v of ['Groups', 'v2', 'new']) expect(() => loadConfig({ ...complete, COMPLETION_MODEL: v }), v).toThrow(ConfigError)
    // An empty value is unset for every setting here: legacy, the safe meaning.
    expect(loadConfig({ ...complete, COMPLETION_MODEL: '' }).COMPLETION_MODEL).toBe('legacy')
    expect(() => loadConfig({ ...complete, COMPLETION_SYNC_INTERVAL_MS: '1000' })).toThrow(ConfigError)
  })
})
