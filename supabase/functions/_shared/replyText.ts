// The new part of an email reply, as text (2026-11-30): the reply without the
// history it quotes or its signature, cut at about 2,000 characters, and the
// files worth naming. Shared with Gio Sales' reply emails (its
// _shared/replyEmail.ts has the same rules; change both together). Only text
// is used, never the sender's HTML. Pure functions; tests in
// __tests__/replyText.test.ts. ASCII only in this file.

const ELLIPSIS = String.fromCharCode(8230)
export const PREVIEW_LIMIT = 2000

/** Plain text from an HTML body: block ends become line breaks, tags go, entities are read. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(style|script|head|title)[\s\S]*?<\/\1>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
}

// Where the quoted history starts. "On <date>, <name> wrote:" (also wrapped over
// two lines by Gmail), its Spanish, Portuguese, French, German and Italian forms,
// Outlook's "-----Original Message-----", its divider line and header block
// ("From: ..." then "Sent:" / "Date:"), and a signature's "-- " line.
const WROTE = /^(on|el|em|le|am|il)\s.+(wrote|escribi.|escreveu|a\s.crit|schrieb|ha\s+scritto)\s*:\s*$/i
const WROTE_START = /^(on|el|em|le|am|il)\s.{4,}$/i
const WROTE_END = /(wrote|escribi.|escreveu|a\s.crit|schrieb|ha\s+scritto)\s*:\s*$/i
const ORIGINAL = /^-{2,}\s*(original message|mensaje original|mensagem original|message d.origine|urspr.ngliche nachricht)\s*-{2,}\s*$/i
const DIVIDER = /^_{8,}\s*$/
const HEADER = /^\*?(from|de|von|da)\s*:\*?\s+\S/i
const HEADER_NEXT = /^\*?(sent|date|enviado|fecha|gesendet|datum|envoy.|inviato|to|para|an|a|subject|asunto)\s*:/i
const SIGNATURE = /^--\s*$/

/** The new part of a reply: everything before the history it quotes and its signature. */
export function stripQuoted(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  let cut = lines.length
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    const next = (lines[i + 1] ?? '').trim()
    if (
      WROTE.test(line) ||
      (WROTE_START.test(line) && !WROTE_END.test(line) && WROTE_END.test(next) && next.length < 120) ||
      ORIGINAL.test(line) ||
      DIVIDER.test(line) ||
      (HEADER.test(line) && HEADER_NEXT.test(next)) ||
      SIGNATURE.test(lines[i]) ||
      // From the first quoted line on, when everything after it is quoted or blank.
      (line.startsWith('>') && lines.slice(i).every((l) => l.trim() === '' || l.trim().startsWith('>')))
    ) {
      cut = i
      break
    }
  }
  return tidy(lines.slice(0, cut).join('\n'))
}

function tidy(text: string): string {
  return text
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** At most `limit` characters, cut at a word, and whether anything was left out. */
export function clip(text: string, limit = PREVIEW_LIMIT): { text: string; cut: boolean } {
  if (text.length <= limit) return { text, cut: false }
  const head = text.slice(0, limit)
  const space = head.search(/\s\S*$/)
  return { text: (space > limit * 0.6 ? head.slice(0, space) : head).trimEnd() + ELLIPSIS, cut: true }
}

/** The reply to show: the new text of the plain body (or of the HTML when there's none). */
export function replyText(body: string | null, html: string | null): { text: string; cut: boolean } {
  const raw = body && body.trim() ? body : html ? htmlToText(html) : ''
  const fresh = stripQuoted(raw)
  // Nothing above the history (a forward, or an odd client): show the start of it all.
  return clip(fresh || tidy(raw))
}

/**
 * Files worth naming: not the pictures in a signature, which mail programs send
 * as attachments named image001.png, image642628.png, Outlook-abc12.png.
 */
export function realFiles(names: string[]): string[] {
  return names.filter((n) => !/^(image\d+|outlook-[a-z0-9]+)\.(png|jpe?g|gif)$/i.test(n.trim()))
}

/** Escaped text as paragraphs, keeping single line breaks. */
export function textToHtml(text: string, escapeHtml: (s: string) => string): string {
  const paras = text.split(/\n{2,}/)
  return paras
    .map((p, i) => `<p style="margin:${i === paras.length - 1 ? '0' : '0 0 12px'};">${escapeHtml(p).replace(/\n/g, '<br />')}</p>`)
    .join('')
}
