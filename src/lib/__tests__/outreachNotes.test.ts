import { describe, expect, it } from 'vitest'
import {
  firstNameOf, noteLimitFrom, noteProblems, noteRoom, noteTemplates, noteVersionFrom, outreachGuide, versionLabel, NOTE_VERSIONS,
} from '../../../supabase/functions/_shared/outreachNotes'

// Notes that went out and landed (Allan's round, 2026-12-19), and the kind that didn't.
const jhair = 'Hola, Jhair!! Soy Allan, headhunter, y estamos trabajando en expandir el equipo comercial de Motive. Vi que llevas 2 años como SDR en Samsara vendiendo software para flotas, justo el mundo de Motive. Tengo una vacante como AE que me encantaría compartirte. ¿Platicamos?'
const alejandra = 'Hola, Alejandra!! Soy Allan, headhunter, y estamos trabajando en expandir el equipo comercial de Motive. Vi que estuviste en ClicOH, del mundo logística, y hoy prospectas PyMEs en Kavak. Tengo una vacante como AE que me encantaría compartirte. ¿Platicamos?'
const es = { action: 'connect' as const, limit: 300, language: 'es' }

describe('outreach notes', () => {
  it('pass the notes that landed', () => {
    expect(jhair.length).toBeLessThanOrEqual(290)
    expect(noteProblems(jhair, es)).toEqual([])
    expect(noteProblems(alejandra, es)).toEqual([])
  })

  it('catch what did not land', () => {
    const cheesy = 'Hola, Ana!! Soy Allan, headhunter, y estamos trabajando en expandir el equipo comercial de Motive. Me encantó eso de "conectar personas, ideas y soluciones", ¡eso está buenísimo! Tengo una vacante como AE. ¿Platicamos?'
    const p = noteProblems(cheesy, es)
    expect(p.some((x) => /filler/.test(x))).toBe(true)
    expect(p.some((x) => /quote/.test(x))).toBe(true)
    expect(noteProblems('¡Hola, Ana!! Soy Allan.', es).some((x) => /no opening/.test(x))).toBe(true)
    expect(noteProblems('Hola Ana! Soy Allan.', es).some((x) => /double/.test(x))).toBe(true)
    expect(noteProblems('Hola, Ana!! El sueldo es de $60k. ¿Platicamos?', es)).toContain('Leave out salary and pay.')
    expect(noteProblems('Hola, Ana!! Vi que egresaste en 2023, eres junior. ¿Platicamos?', es)).toContain('Leave out age, graduation year and how junior they are.')
    expect(noteProblems('Hola, Ana!! Mira motive.com 🚚 ¿Platicamos?', es)).toEqual(expect.arrayContaining(['No links.', 'No emojis.']))
    expect(noteProblems('Hola, Ana!! Vi que eres SDR. Vi que hablas inglés. ¿Platicamos?', es)).toContain('One personal line only.')
  })

  it('keep room under the account limit, and point to version E at 200', () => {
    const long = jhair + ' Saludos.'
    expect(noteRoom(300)).toBe(290)
    expect(noteProblems('x'.repeat(291), { action: 'connect', limit: 300, language: null })[0]).toMatch(/291 characters; keep it at 290/)
    expect(noteProblems(long, { ...es, limit: 200 })[0]).toMatch(/at 190 or under.*Use version E/)
    expect(noteProblems('x'.repeat(600), { action: 'message', limit: 300, language: null })).toEqual([])
    expect(noteProblems(jhair, { ...es, limit: null })).toEqual([])
  })

  it('English notes open with Hi and may use apostrophes', () => {
    const en = "Hi Ana! I'm Allan, a headhunter, and we're growing Motive's sales team. I saw you've been 2 years as SDR at Samsara, doing outbound. I have an AE opening I'd love to share with you. Up for a quick chat?"
    expect(noteProblems(en, { action: 'connect', limit: 300, language: 'en' })).toEqual([])
    expect(noteProblems('Hello Ana, ' + en.slice(8), { action: 'connect', limit: 300, language: 'en' })).toContain('Open with "Hi {Name}!".')
  })

  it('sign with the recruiter\'s own first name, never someone else\'s', () => {
    expect(firstNameOf('javier  morales')).toBe('Javier')
    expect(firstNameOf('allan@virgilio.tech')).toBeNull()
    expect(firstNameOf(null)).toBeNull()
    const t = noteTemplates('Javier')
    for (const v of NOTE_VERSIONS) {
      expect(t.es[v]).toContain('Soy Javier')
      expect(t.en[v]).toContain("I'm Javier")
      expect(t.es[v]).not.toContain('Allan')
    }
    const guide = outreachGuide('Javier', 300).join('\n')
    expect(guide).toContain('Sign as Javier')
    expect(guide).toContain('take 300 characters'.replace('take', 'takes'))
    expect(outreachGuide(null, null).join('\n')).toMatch(/ask them in plain text how to sign/)
    expect(outreachGuide('Ana', 200).join('\n')).toMatch(/At 200, write version E/)
  })

  it('the fixed parts leave room for the personal line', () => {
    // The guide's numbers: about 175 characters fixed, so 110 to 120 for "Vi que...".
    const fixed = noteTemplates('Allan').es.A.replace(/\{[^}]*\}/g, '').length
    expect(fixed).toBeGreaterThan(150)
    expect(fixed).toBeLessThan(200)
    expect(noteTemplates('Allan').es.E.replace(/\{[^}]*\}/g, '').length).toBeLessThan(150)
  })

  it('reads limits and versions safely', () => {
    expect(noteLimitFrom(300)).toBe(300)
    expect(noteLimitFrom('200')).toBe(200)
    expect(noteLimitFrom(5000)).toBeNull()
    expect(noteLimitFrom('x')).toBeNull()
    expect(noteVersionFrom('c')).toBe('C')
    expect(noteVersionFrom('Z')).toBeNull()
    expect(versionLabel('C', 'Motive')).toBe("Version C \u00b7 Link to Motive's market")
    expect(versionLabel('A', null)).toBe('Version A \u00b7 Time in the role')
  })
})
