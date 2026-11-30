import { describe, expect, it } from 'vitest'
import { talentQuestion, talentQuestions } from '../../../supabase/functions/_shared/talentQuestions.ts'

const row = (id: string, field_type: string, extra: Record<string, unknown> = {}) => ({
  id,
  field_label: `Question ${id}`,
  field_type,
  is_required: true,
  ...extra,
})

describe('Talent Apply screening questions (2026-11-30)', () => {
  it('sends the post\'s own questions, custom ones included, in order', () => {
    const qs = talentQuestions(
      [row('a', 'textarea'), row('b', 'select'), row('c', 'number', { is_required: false })],
      { b: [{ value: 'x', label: 'X' }, { value: 'y', label: 'Y' }] },
      null,
    )
    expect(qs.map((q) => [q.id, q.type, q.required])).toEqual([
      ['a', 'textarea', true],
      ['b', 'select', true],
      ['c', 'number', false],
    ])
    expect(qs[1].options).toEqual([{ value: 'x', label: 'X' }, { value: 'y', label: 'Y' }])
  })

  it('leaves out what Talent.com cannot ask', () => {
    const qs = talentQuestions([row('a', 'audio'), row('b', 'video'), row('c', 'file'), row('d', 'recruiter'), row('e', 'text')], {}, null)
    expect(qs.map((q) => q.id)).toEqual(['e'])
  })

  it('turns each kind into one Talent.com understands', () => {
    expect(talentQuestion(row('y', 'checkbox'))?.options?.map((o) => o.label)).toEqual(['Yes', 'No'])
    expect(talentQuestion(row('m', 'checkbox_group'), [{ value: '1', label: 'One' }])?.type).toBe('multiselect')
    expect(talentQuestion(row('s', 'select'))?.type).toBe('text') // no choices to offer
    expect(talentQuestion(row('l', 'linkedin'))?.type).toBe('url')
    const pay = talentQuestion(row('p', 'salary', { field_config: { currency: 'usd', period: 'monthly' } }))
    expect(pay).toMatchObject({ type: 'number', question: 'Question p (USD per month)' })
    expect(talentQuestion(row('w', 'location'))?.question).toBe('Question w (city, country)')
    const score = talentQuestion(row('e', 'score', { field_config: { max: 5, min_label: 'No English', max_label: 'Native speaker' } }))
    expect(score?.options?.map((o) => o.label)).toEqual(['1 (No English)', '2', '3', '4', '5 (Native speaker)'])
  })

  it('uses the questions kept in the post when it has no rows, without the basics', () => {
    const inline = [
      { id: 'full_name', type: 'text', label: 'Full name', required: true },
      { id: 'resume', type: 'file', label: 'Resume', required: true },
      { id: 'notice', type: 'select', label: 'Notice period', required: false, options: [{ label: '1 week', value: '1w' }] },
      { id: 'relocate', type: 'yesno', label: 'Can you relocate?', required: true },
      { id: 'why', type: 'longtext', label: 'Why us?', required: true },
    ]
    const qs = talentQuestions([], {}, inline)
    expect(qs.map((q) => [q.id, q.type])).toEqual([
      ['notice', 'select'],
      ['relocate', 'select'],
      ['why', 'textarea'],
    ])
    expect(qs[0].options).toEqual([{ value: '1w', label: '1 week' }])
  })

  it('answers with nothing rather than failing on a post with no questions', () => {
    expect(talentQuestions([], {}, undefined)).toEqual([])
  })
})
