import { describe, expect, it } from 'vitest'
import { QUEUE_MAX, STOPPED_STEP_RESULT, agentSystemPrompt, queuedFrom, queuedMessageText, repairTranscript } from '../../../supabase/functions/_shared/helperAgent'

const text = (t: string) => ({ type: 'text', text: t })
const call = (id: string) => ({ type: 'tool_use', id, name: 'open_page', input: { url: 'https://www.linkedin.com/search/results/people/' } })
const result = (id: string, content = 'ok') => ({ type: 'tool_result', tool_use_id: id, content })

describe('repairTranscript (Stop mid-step, 2026-12-22)', () => {
  it('leaves a well-formed transcript exactly as it was', () => {
    const messages = [
      { role: 'user', content: [text('find SDRs')] },
      { role: 'assistant', content: [call('t1')] },
      { role: 'user', content: [result('t1')] },
      { role: 'assistant', content: [text('Done.')] },
      { role: 'user', content: [text('thanks')] },
    ]
    expect(repairTranscript(messages)).toBe(messages)
  })

  it('mends the SDR conversation: a call stopped mid-step, then four messages in a row', () => {
    const messages = [
      { role: 'user', content: [text('restart the SDR search')] },
      { role: 'assistant', content: [{ type: 'thinking', thinking: '', signature: 'x' }, call('toolu_stopped')] },
      { role: 'user', content: [text('MESSAGE: Seems like a lot of these candidates...')] },
      { role: 'user', content: [text('MESSAGE: Not australia, and signapore.')] },
      { role: 'user', content: [text('MESSAGE: Seems like a lot of these candidates...')] },
      { role: 'user', content: [text('MESSAGE: Not australia, and signapore.')] },
    ]
    const out = repairTranscript(messages) as Array<{ role: string; content: Array<Record<string, unknown>> }>
    expect(out).toHaveLength(3)
    expect(out.map((m) => m.role)).toEqual(['user', 'assistant', 'user'])
    // The stopped call is answered first, then every message in order.
    expect(out[2].content[0]).toEqual({ type: 'tool_result', tool_use_id: 'toolu_stopped', content: STOPPED_STEP_RESULT, is_error: true })
    expect(out[2].content.slice(1).map((b) => b.text)).toEqual([
      'MESSAGE: Seems like a lot of these candidates...',
      'MESSAGE: Not australia, and signapore.',
      'MESSAGE: Seems like a lot of these candidates...',
      'MESSAGE: Not australia, and signapore.',
    ])
    // Gio's earlier messages are never changed.
    expect(out[1]).toBe(messages[1])
  })

  it('answers a call that is the last thing in the transcript', () => {
    const messages = [{ role: 'user', content: [text('go')] }, { role: 'assistant', content: [call('a'), call('b')] }]
    const out = repairTranscript(messages) as Array<{ role: string; content: Array<Record<string, unknown>> }>
    expect(out).toHaveLength(3)
    expect(out[2].content.map((b) => b.tool_use_id)).toEqual(['a', 'b'])
  })

  it('fills only the answers that are missing, keeps results before text, drops answers to no call', () => {
    const messages = [
      { role: 'user', content: [text('go')] },
      { role: 'assistant', content: [call('a'), call('b')] },
      { role: 'user', content: [text('queued note'), result('a', 'page read'), result('zzz')] },
    ]
    const out = repairTranscript(messages) as Array<{ role: string; content: Array<Record<string, unknown>> }>
    expect(out[2].content.map((b) => b.type === 'tool_result' ? `r:${b.tool_use_id}` : `t:${b.text}`)).toEqual(['r:a', 'r:b', 't:queued note'])
    expect(out[2].content[0].content).toBe('page read')
  })

  it('puts a queued message after the step results it was written beside', () => {
    // takeQueued adds the message first; the browser results arrive just after.
    const messages = [
      { role: 'user', content: [text('go')] },
      { role: 'assistant', content: [call('a')] },
      { role: 'user', content: [text('WRITTEN WHILE YOU WERE WORKING ... MESSAGE: not Australia')] },
      { role: 'user', content: [result('a', 'search page')] },
    ]
    const out = repairTranscript(messages) as Array<{ role: string; content: Array<Record<string, unknown>> }>
    expect(out).toHaveLength(3)
    expect(out[2].content.map((b) => b.type)).toEqual(['tool_result', 'text'])
    expect(out[2].content[0].content).toBe('search page')
  })

  it('reads a plain-text user message as text', () => {
    const messages = [{ role: 'user', content: 'hi' }, { role: 'user', content: [text('again')] }]
    const out = repairTranscript(messages) as Array<{ content: Array<Record<string, unknown>> }>
    expect(out).toHaveLength(1)
    expect(out[0].content.map((b) => b.text)).toEqual(['hi', 'again'])
  })
})

describe('queued messages (2026-12-22)', () => {
  it('keeps real messages, in order, at most QUEUE_MAX', () => {
    const id = '4b881217-ff38-499c-b566-6ec627d9e844'
    const raw = [{ text: '  not Australia  ', jobs: [id, 'nope'] }, { text: 'x' }, null, ...Array.from({ length: 8 }, (_, i) => ({ text: `msg ${i}` }))]
    const out = queuedFrom(raw)
    expect(out).toHaveLength(QUEUE_MAX)
    expect(out[0]).toEqual({ text: 'not Australia', jobs: [id], searches: [] })
    expect(out[1].text).toBe('msg 0')
    expect(queuedFrom('nope')).toEqual([])
  })

  it('tells Gio to adjust what it is doing, with the message last', () => {
    const t = queuedMessageText('Not Australia and Singapore', ['JOB: SDR'])
    expect(t.startsWith('WRITTEN WHILE YOU WERE WORKING')).toBe(true)
    expect(t).toContain('TAGGED JOB BRIEF')
    expect(t.endsWith('MESSAGE: Not Australia and Singapore')).toBe(true)
  })

  it('Gio is told how to take a message written while it works', () => {
    const p = agentSystemPrompt({ goal: 'x', person: null, linkedin_url: null, inGio: null, dossiers: [], jobs: [], today: '2026-12-22', userName: 'Allan', noteLimit: null } as never)
    expect(p).toContain('WRITTEN WHILE YOU WERE WORKING')
    expect(p).toContain('Not run: the recruiter pressed Stop')
  })
})
