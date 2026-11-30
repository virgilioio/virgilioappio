import { describe, expect, it, vi } from 'vitest'

// atsEmail.ts reaches referenceTokens.ts, which loads the Deno Supabase client.
vi.mock('../referenceTokens.ts', () => ({ appBase: () => 'https://app.gogio.io', adminClient: () => null }))

import { clip, htmlToText, realFiles, replyText, stripQuoted, textToHtml } from '../replyText'
import { replyMessage, type Alert } from '../../candidate-reply-notify/email'

describe('stripQuoted', () => {
  it('cuts Gmail quotes, one line or wrapped', () => {
    expect(stripQuoted('Tuesday works.\n\nOn Sun, Nov 29, 2026 at 9:02 PM Allan <a@virgilio.tech> wrote:\n> Hi')).toBe('Tuesday works.')
    expect(stripQuoted('Yes.\n\nOn Sun, Nov 29, 2026 at 9:02 PM Allan <\na@virgilio.tech> wrote:\n> Hi')).toBe('Yes.')
  })
  it('cuts Spanish and Portuguese quotes', () => {
    expect(stripQuoted('Perfecto.\nEl dom, 29 nov 2026 a las 21:02, Allan escribió:\n> Hola')).toBe('Perfecto.')
    expect(stripQuoted('Combinado.\nEm dom., 29 de nov. de 2026 às 21:02, Allan escreveu:\n> Oi')).toBe('Combinado.')
  })
  it('cuts Outlook headers and signatures, keeps answers between quotes', () => {
    expect(stripQuoted('Costs attached.\r\n\r\nFrom: Allan <a@virgilio.tech>\r\nSent: Sunday\r\nTo: x')).toBe('Costs attached.')
    expect(stripQuoted('See you.\n-- \nPriya')).toBe('See you.')
    const inline = '> Tuesday?\nYes.\n> Salary?\n45k.'
    expect(stripQuoted(inline)).toBe(inline)
  })
})

describe('replyText', () => {
  it('reads HTML when there is no text, and clips long replies', () => {
    expect(replyText(null, '<div>Hi <b>Ana</b>,</div><div>Tuesday&nbsp;works.</div>').text).toBe('Hi Ana,\nTuesday works.')
    expect(htmlToText('a<br>b &amp; c')).toBe('a\nb & c')
    const c = clip('word '.repeat(600))
    expect(c.cut).toBe(true)
    expect(c.text.endsWith('word…')).toBe(true)
  })
  it('leaves signature pictures out of the files', () => {
    expect(realFiles(['image001.png', 'Outlook-ab12.png', 'CV Priya.pdf'])).toEqual(['CV Priya.pdf'])
  })
  it('escapes text into paragraphs', () => {
    expect(textToHtml('<b>x</b>\n\ny', (s) => s.replace(/</g, '&lt;').replace(/>/g, '&gt;'))).toBe(
      '<p style="margin:0 0 12px;">&lt;b&gt;x&lt;/b&gt;</p><p style="margin:0;">y</p>',
    )
  })
})

const alert: Alert = {
  alert_id: 'a1', to_email: 'r@virgilio.tech', to_name: 'Rosa', wants_email: true, time_zone: 'America/Mexico_City',
  candidate_name: 'Priya Raman', candidate_email: 'priya@example.com', job_title: 'Senior Product Designer',
  subject: 'Re: Next steps', body_text: 'Thursday at 10 works. <script>x</script>\n\nOn Mon, Rosa wrote:\n> Can you do Thursday?',
  body_html: null, received_at: '2026-11-30T16:05:00Z', attachments: [{ filename: 'Portfolio.pdf' }, { filename: 'image001.png' }],
  action_url: '/inbox/t1', in_inbox: true,
}

describe('replyMessage', () => {
  it('shows the reply, the job, the files and Reply in Gio', () => {
    const m = replyMessage(alert, 'https://app.gogio.io')
    expect(m.subject).toBe('Priya Raman replied: Re: Next steps')
    expect(m.html).toContain('Thursday at 10 works. &lt;script&gt;x&lt;/script&gt;')
    expect(m.html).not.toContain('Can you do Thursday')
    expect(m.html).toContain('Senior Product Designer')
    expect(m.html).toContain('1 file: Portfolio.pdf')
    expect(m.html).toContain('https://app.gogio.io/inbox/t1')
    expect(m.html).toContain('Reply in Gio')
    expect(m.html).toContain('Mon, Nov 30, 10:05 AM CST')
    expect(m.text).toContain('Thursday at 10 works.')
  })
  it('opens the profile for someone without the Inbox', () => {
    const m = replyMessage({ ...alert, in_inbox: false, action_url: '/jobs/j1/candidates/c1?tab=activity' }, 'https://app.gogio.io/')
    expect(m.html).toContain('Open in Gio')
    expect(m.html).toContain('https://app.gogio.io/jobs/j1/candidates/c1?tab=activity')
  })
})
