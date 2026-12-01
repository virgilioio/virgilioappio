import { describe, expect, it } from 'vitest'
import { avatarPath } from '../../hooks/useUserProfile'

const U = '11111111-1111-4111-8111-111111111111'

describe('Profile photos go in the person\'s own folder (2026-12-01)', () => {
  it('starts with the user id, the only folder the storage rules let them write', () => {
    const p = avatarPath(U, { name: 'Me.JPG', type: 'image/jpeg' }, 1)
    expect(p.split('/')[0]).toBe(U)
    expect(p).toBe(`${U}/avatar-1.jpg`)
  })
  it('gets a new name each time, so the new photo is not hidden by the cached one', () => {
    expect(avatarPath(U, { name: 'a.png', type: 'image/png' }, 1)).not.toBe(avatarPath(U, { name: 'a.png', type: 'image/png' }, 2))
  })
  it('takes the extension from the type, else a clean one from the name, else jpg', () => {
    expect(avatarPath(U, { name: 'photo', type: 'image/webp' }, 3)).toBe(`${U}/avatar-3.webp`)
    expect(avatarPath(U, { name: 'x.HEIC', type: '' }, 4)).toBe(`${U}/avatar-4.heic`)
    expect(avatarPath(U, { name: 'noext', type: '' }, 5)).toBe(`${U}/avatar-5.jpg`)
    expect(avatarPath(U, { name: 'a.p/n..g', type: '' }, 6)).toBe(`${U}/avatar-6.g`)
  })
})
