import { afterEach, describe, expect, it } from 'vitest'
import { afterSignIn, clearSignedOut, noteSignedOut, safeRedirect, signInPath } from '../authRedirect'

describe('Sign-in keeps the page a link asked for (2026-12-01)', () => {
  afterEach(() => clearSignedOut())

  it('sends a signed-out link to sign-in with where it was going', () => {
    const p = '/jobs/j1/candidates/c1?focus=approval'
    expect(signInPath(p)).toBe(`/auth?redirect=${encodeURIComponent(p)}`)
    expect(afterSignIn(new URLSearchParams(signInPath(p).split('?')[1]).get('redirect'))).toBe(p)
  })

  it('needs no redirect for Home', () => {
    expect(signInPath('/')).toBe('/auth')
    expect(signInPath('/dashboard')).toBe('/auth')
  })

  it('only ever returns to a Gio page', () => {
    for (const bad of ['//evil.com', '/\\evil.com', 'https://evil.com', 'evil.com', '/auth', '/auth?redirect=/x', '/auth/callback', '/x\nSet-Cookie', '', null, undefined]) {
      expect(safeRedirect(bad as string)).toBeNull()
      expect(afterSignIn(bad as string)).toBe('/dashboard')
    }
    expect(safeRedirect('/settings?tab=booking#x')).toBe('/settings?tab=booking#x')
  })

  it('starts at Home after logging out on purpose', () => {
    noteSignedOut()
    expect(signInPath('/jobs/j1/candidates/c1')).toBe('/auth')
    clearSignedOut()
    expect(signInPath('/jobs/j1')).toBe('/auth?redirect=%2Fjobs%2Fj1')
  })
})
