/**
 * Where sign-in sends you afterwards (2026-12-01). A link into Gio opened while
 * signed out (Slack, an email, the bell on another device) goes to sign-in with
 * the page it asked for in ?redirect=, and sign-in returns there. Only a Gio
 * page is ever a destination: a path from the root, never another site.
 */

const HOME = '/dashboard'

// Logging out on purpose isn't a link to come back to: whoever signs in next
// starts at Home. Set by logout, cleared once sign-in has shown.
let signedOutOnPurpose = false
export function noteSignedOut(): void {
  signedOutOnPurpose = true
}
export function clearSignedOut(): void {
  signedOutOnPurpose = false
}

/** A redirect that is safe to follow, or null: "/jobs/1?tab=offer" yes; "//evil.com", "/\\evil.com", "https://…" no. */
export function safeRedirect(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return null
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f]/.test(raw)) return null
  // Never back to sign-in itself (or its callback), which would loop.
  if (raw === '/auth' || raw.startsWith('/auth?') || raw.startsWith('/auth/')) return null
  return raw
}

/** Sign-in's address for someone who was on `path` (path + search + hash). */
export function signInPath(path: string): string {
  if (signedOutOnPurpose) return '/auth'
  const next = safeRedirect(path)
  if (!next || next === '/' || next === HOME) return '/auth'
  return `/auth?redirect=${encodeURIComponent(next)}`
}

/** Where to go once signed in. */
export function afterSignIn(raw: string | null | undefined): string {
  return safeRedirect(raw) ?? HOME
}
