import { describe, expect, it } from 'vitest'
import { helperConversationsText } from '@/hooks/useHelperConversations'

describe('the Find page names Gio Helper conversations (2026-12-19)', () => {
  it('says nothing for none, and counts one or many', () => {
    expect(helperConversationsText(undefined)).toBeNull()
    expect(helperConversationsText(0)).toBeNull()
    expect(helperConversationsText(1)).toBe('Worked on in one of your Gio Helper conversations')
    expect(helperConversationsText(3)).toBe('Worked on in 3 of your Gio Helper conversations')
  })
})
