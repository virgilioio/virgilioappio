// Gio Helper's outreach notes (Allan, 2026-12-19): the guide built from the invite notes
// that landed, the five template versions in Spanish and English, and the checks a draft
// passes before the recruiter sees it. Pure: tested from src/lib/__tests__/outreachNotes.test.ts.
// ASCII only: accented letters are written as \u escapes.

export type NoteVersion = 'A' | 'B' | 'C' | 'D' | 'E'
export const NOTE_VERSIONS: NoteVersion[] = ['A', 'B', 'C', 'D', 'E']

/** LinkedIn's note box: 300 characters with Premium, 200 without. */
export const NOTE_LIMIT_PREMIUM = 300
export const NOTE_LIMIT_FREE = 200

/** A limit the extension reported, or null when it is not one LinkedIn uses. */
export function noteLimitFrom(raw: unknown): number | null {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN
  return Number.isInteger(n) && n >= 100 && n <= 400 ? n : null
}

/**
 * How long Gio's draft may be under a limit: a long name or company can push a note
 * written to the limit over it, so 290 of 300 and 190 of 200.
 */
export function noteRoom(limit: number): number {
  return limit - 10
}

/** What the card shows beside the draft: "Version C, Link to Motive's market" (joined by a middle dot). */
export function versionLabel(version: NoteVersion, client: string | null): string {
  const c = client && client.trim() ? client.trim() : null
  switch (version) {
    case 'A':
      return 'Version A \u00b7 Time in the role'
    case 'B':
      return 'Version B \u00b7 What they do'
    case 'C':
      return c ? `Version C \u00b7 Link to ${c}'s market` : 'Version C \u00b7 Link to the market'
    case 'D':
      return 'Version D \u00b7 Background'
    case 'E':
      return 'Version E \u00b7 Short'
  }
}

export function noteVersionFrom(raw: unknown): NoteVersion | null {
  const v = typeof raw === 'string' ? raw.trim().toUpperCase() : ''
  return (NOTE_VERSIONS as string[]).includes(v) ? (v as NoteVersion) : null
}

/** The name notes are signed with: the first word of the profile's name. */
export function firstNameOf(fullName: string | null | undefined): string | null {
  const first = (fullName ?? '').trim().split(/\s+/)[0] ?? ''
  if (!first || first.includes('@')) return null
  return first.charAt(0).toUpperCase() + first.slice(1)
}

const A = '\u00e1'
const E = '\u00e9'
const I = '\u00ed'
const O = '\u00f3'
const Q = '\u00bf'

/** The five versions, with the sender's name filled in and the rest as slots Gio fills. */
export function noteTemplates(sender: string): { es: Record<NoteVersion, string>; en: Record<NoteVersion, string> } {
  const s = sender
  const fixedEs = `Hola, {Nombre}!! Soy ${s}, headhunter, y estamos trabajando en expandir el equipo {equipo} de {cliente}.`
  const askEs = `Tengo una vacante como {rol} que me encantar${I}a compartirte. ${Q}Platicamos?`
  const fixedEn = `Hi {Name}! I'm ${s}, a headhunter, and we're growing {client}'s {team} team.`
  const askEn = `I have an {role} opening I'd love to share with you. Up for a quick chat?`
  return {
    es: {
      A: `${fixedEs} Vi que llevas {X a${'\u00f1'}os} como {rol actual} en {Empresa} {haciendo outbound / generando pipeline}. ${askEs}`,
      B: `${fixedEs} Vi que en {Empresa} {prospectas PyMEs / haces outbound con C-levels / llamadas en fr${I}o}. ${askEs}`,
      C: `${fixedEs} Vi que en {Empresa} {vendes software para flotas / estuviste en log${I}stica}, muy cerca del mundo de {cliente}. ${askEs}`,
      D: `${fixedEs} Vi que est${A}s como {rol actual} en {Empresa} y que {vienes de call center / te mueves en ingl${E}s y espa${'\u00f1'}ol / vienes de ingenier${I}a industrial}. ${askEs}`,
      E: `Hola, {Nombre}!! Soy ${s}, headhunter. Estamos creciendo el equipo {equipo} de {cliente} y vi que {dato corto}. Tengo una vacante de {rol} para ti. ${Q}Platicamos?`,
    },
    en: {
      A: `${fixedEn} I saw you've been {X years} as {current role} at {Company}, {doing outbound / building pipeline}. ${askEn}`,
      B: `${fixedEn} I saw that at {Company} you {prospect SMBs / run outbound to C-levels / make cold calls}. ${askEn}`,
      C: `${fixedEn} I saw that at {Company} you {sell fleet software / worked in logistics}, very close to {client}'s world. ${askEn}`,
      D: `${fixedEn} I saw you're {current role} at {Company} and that you {come from a call center / work in English and Spanish / have an engineering background}. ${askEn}`,
      E: `Hi {Name}! I'm ${s}, a headhunter. We're growing {client}'s {team} team and I saw {short fact}. I have an {role} opening for you. Up for a quick chat?`,
    },
  }
}

/** The guide as Gio reads it, with the account's limit and the sender's name. */
export function outreachGuide(sender: string | null, limit: number | null): string[] {
  const room = noteRoom(limit ?? NOTE_LIMIT_PREMIUM)
  const lines: string[] = []
  lines.push('OUTREACH NOTES (what has landed; follow it for every connection note and message you draft):')
  if (sender) lines.push(`- Sign as ${sender}: the recruiter's first name, as in "Soy ${sender}" or "I'm ${sender}". Never any other name.`)
  else lines.push('- The recruiter has no name on their Gio profile: before the first draft, ask them in plain text how to sign their notes, and use that.')
  lines.push('- Language: before the first draft in a conversation, unless the recruiter already said it, call ask_user (permission "none") asking which language to write in, with options "Espa\u00f1ol" and "English" (value es / en), recommended=true on the one that fits the people and the job (Spanish for Mexico and Latin America), other_label "Another language...". Keep that language for the conversation. For another language, follow the same structure in it.')
  lines.push(limit
    ? `- Length: this account's note box takes ${limit} characters. Keep a connection note at ${room} or under, so a long name still fits.${limit <= NOTE_LIMIT_FREE ? ' At 200, write version E.' : ''}`
    : `- Length: LinkedIn allows 300 characters with Premium and 200 without; this account's box has not been seen yet. Keep a connection note at ${noteRoom(NOTE_LIMIT_PREMIUM)} or under; if the send answers too_long, rewrite it as version E for that limit.`)
  lines.push('- Structure, in this order and nothing else: (1) the greeting, "Hola, {Nombre}!!" with no opening "\u00a1" and the double "!!" (English: "Hi {Name}!"); (2) who and why, always the same words: "Soy {sender}, headhunter, y estamos trabajando en expandir el equipo {team} de {client}." with the team and client from the job (comercial for sales roles); (3) ONE personal line, "Vi que..." with one or two concrete facts from their profile; (4) the offer, "Tengo una vacante como {role} que me encantar\u00eda compartirte." with the role as CVs say it (AE for Account Executive); (5) the ask, "\u00bfPlaticamos?".')
  lines.push('- What works: specific facts said plainly (their role, company, how long, what they actually do: outbound, cold calls, prospecting SMBs, selling to C-levels); a real link to the client\'s market when there is one ("vendiendo software para flotas, justo el mundo de Motive"); background that matters for the role (call center, bilingual, engineering, SDR to AE). Casual, short, direct, as people talk.')
  lines.push('- Never: quoting their About back to them; compliments or filler ("buen\u00edsimo", "s\u00faper buen perfil", "se ve que te ha ido muy bien"); salary or pay; age, graduation year or how junior they are; job changes or company size; links, emojis or a description of the role; more than one personal line.')
  lines.push('- Pick a version per person from their profile and pass it as version: C when they have a real link to the client\'s market; B when the profile says plainly what they do; D when their background matters for the role; A (time in the role) otherwise; E when the limit is 200. Templates, slots in braces:')
  const t = noteTemplates(sender ?? '{tu nombre}')
  for (const v of NOTE_VERSIONS) lines.push(`  ${v} (es): ${t.es[v]}`)
  for (const v of NOTE_VERSIONS) lines.push(`  ${v} (en): ${t.en[v]}`)
  lines.push('- A message (send_message, to someone already connected) follows the same structure and tone; it may say a little more, still short.')
  return lines
}

const FILLER = [
  /buen[i\u00ed]simo/i,
  /s[u\u00fa]per buen perfil/i,
  /se ve que te ha ido/i,
  /me encant[o\u00f3] (eso|lo) de/i,
  /incre[i\u00ed]ble perfil/i,
  /perfilaz[o]/i,
  /impresionante/i,
  /\b(amazing|impressive|great|awesome) (profile|background|work)\b/i,
  /\bi love (that|your|how)\b/i,
]
const PAY = /\b(salario|sueldo|compensaci[o\u00f3]n|salary|compensation|pay range|ote)\b|\$\s?\d|\b\d+\s?k\b|\b(usd|mxn)\b/i
const AGE = /\b(edad|a[n\u00f1]os de edad|generaci[o\u00f3]n \d{4}|egresad[oa]s? (en|de) \d{4}|reci[e\u00e9]n egresad[oa]|graduated in \d{4}|class of \d{4}|junior)\b/i
const MOVES = /\b(cambios? de (trabajo|empleo)|brincas? de|job[- ]hopp|empresa (peque[n\u00f1]a|chica)|small company|tiny company|startup peque)/i
const LINK = /https?:\/\/|\bwww\.|\b[a-z0-9-]+\.(com|io|mx|co|net|org)\b/i
const EMOJI = /\p{Extended_Pictographic}/u
// A quotation of four words or more in double quotes or guillemets (an apostrophe is not a quote).
const QUOTE = /["\u201c\u00ab][^"\u201c\u201d\u00ab\u00bb]*?(\S+\s+){3,}\S+[^"\u201c\u201d\u00ab\u00bb]*?["\u201d\u00bb]/

/**
 * What is wrong with Gio's draft by the guide, in words Gio can act on; empty when it is fine.
 * Only Gio's drafts are checked: what the recruiter writes on the card goes as they wrote it.
 */
export function noteProblems(text: string, opts: { action: 'connect' | 'message'; limit: number | null; language: string | null }): string[] {
  const t = text.trim()
  const out: string[] = []
  if (opts.action === 'connect') {
    const limit = opts.limit ?? NOTE_LIMIT_PREMIUM
    const room = noteRoom(limit)
    if (t.length > room) out.push(`It is ${t.length} characters; keep it at ${room} or under (the box takes ${limit}).${limit <= NOTE_LIMIT_FREE ? ' Use version E.' : ' Shorten the personal line.'}`)
  }
  if (/^\u00a1/.test(t)) out.push('Open with "Hola, {Nombre}!!" with no opening "\u00a1".')
  if (opts.language === 'es' && !/^hola,\s+[^!]{1,60}!!/i.test(t)) out.push('Open with "Hola, {Nombre}!!": a comma after Hola and the double "!!".')
  if (opts.language === 'en' && !/^hi\s+[^!]{1,60}!/i.test(t)) out.push('Open with "Hi {Name}!".')
  if (FILLER.some((r) => r.test(t))) out.push('Leave out compliments and filler; say the facts plainly.')
  if (QUOTE.test(t)) out.push('Do not quote their profile back to them; say what they do in your own words.')
  if (PAY.test(t)) out.push('Leave out salary and pay.')
  if (AGE.test(t)) out.push('Leave out age, graduation year and how junior they are.')
  if (MOVES.test(t)) out.push('Leave out job changes and company size.')
  if (LINK.test(t)) out.push('No links.')
  if (EMOJI.test(t)) out.push('No emojis.')
  const personal = (t.match(/\b(vi que|i saw|vi tambi[e\u00e9]n|also saw)\b/gi) ?? []).length
  if (personal > 1) out.push('One personal line only.')
  return out
}
