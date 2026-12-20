import { describe, expect, it } from 'vitest'
import { intakeFrameAncestors } from './intakeFrame'

describe('intakeFrameAncestors', () => {
  it('lets only the app and the marketing site frame the intake in production', () => {
    expect(intakeFrameAncestors('production')).toBe("frame-ancestors 'self' https://www.remontaservices.com.au https://remontaservices.com.au")
  })
  it('also admits Vercel previews and localhost everywhere else', () => {
    for (const env of ['preview', 'development', undefined]) {
      expect(intakeFrameAncestors(env)).toBe("frame-ancestors 'self' https://www.remontaservices.com.au https://remontaservices.com.au https://*.vercel.app http://localhost:*")
    }
  })
})
