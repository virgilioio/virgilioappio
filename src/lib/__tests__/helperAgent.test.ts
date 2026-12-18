import { describe, expect, it } from 'vitest'
import {
  AGENT_TOOLS,
  EMPTY_USAGE,
  FREE_ADDS,
  RUN_TOKEN_CAP,
  TURNS_PER_RUN,
  addUsage,
  agentSystemPrompt,
  answerResult,
  askFromInput,
  gateFor,
  goalMessage,
  jobsBlock,
  lookupErrorWords,
  overCap,
  reportFrom,
  runView,
  shouldContinue,
  spendPermission,
  stepDetail,
  stepLabel,
  toolResultText,
  toolUses,
  type AgentContext,
  type AgentJob,
  type Names,
  type PendingAsk,
  type Permission,
} from '../../../supabase/functions/_shared/helperAgent'

const job: AgentJob = {
  id: 'job-1',
  title: 'Head of Design',
  job_code: 'VG-7K3P',
  client: 'Clera',
  skills: ['Figma', 'Design systems', 'Research'],
  skill_priorities: { Figma: 'must' },
  location: 'Mexico City',
  additional_locations: ['Remote'],
  work_mode: 'hybrid',
  min_years: 6,
  max_years: null,
  salary_min: 80000,
  salary_max: 110000,
  currency: 'MXN',
  salary_period: 'monthly',
}

const names: Names = { person: 'Priya Raman', jobs: { 'job-1': 'Head of Design' } }

describe('tools', () => {
  it('are strict, with closed schemas and every property required', () => {
    for (const t of AGENT_TOOLS) {
      expect(t.strict).toBe(true)
      const schema = t.input_schema as { additionalProperties: boolean; properties: Record<string, unknown>; required: string[] }
      expect(schema.additionalProperties).toBe(false)
      expect([...schema.required].sort()).toEqual(Object.keys(schema.properties).sort())
    }
    expect(AGENT_TOOLS.map((t) => t.name)).toEqual(['lookup_person', 'list_open_jobs', 'job_stages', 'read_gio_fit', 'add_to_gio', 'find_people', 'find_contact_details', 'ask_user'])
  })
  it('never name the provider', () => {
    const text = JSON.stringify(AGENT_TOOLS).toLowerCase()
    expect(text).not.toContain('apollo')
    expect(text).toContain('credit')
  })
})

describe('gates', () => {
  it('lets the first five adds through and asks for the sixth', () => {
    const state = { usage: { ...EMPTY_USAGE, adds: FREE_ADDS - 1 }, permissions: [] as Permission[] }
    expect(gateFor('add_to_gio', { permission_id: null }, state).ok).toBe(true)
    const sixth = gateFor('add_to_gio', { permission_id: null }, { ...state, usage: { ...EMPTY_USAGE, adds: FREE_ADDS } })
    expect(sixth.ok).toBe(false)
    if (!sixth.ok) {
      expect(sixth.permission).toBe('add')
      expect(sixth.why).toContain('ask_user')
    }
  })
  it('takes a live add permission and refuses a spent one or one of the wrong kind', () => {
    const perms: Permission[] = [
      { id: 'p-add', kind: 'add', count: 2, left: 1, at: 'now' },
      { id: 'p-spent', kind: 'add', count: 1, left: 0, at: 'now' },
      { id: 'p-credits', kind: 'credits', count: 1, left: 1, at: 'now' },
    ]
    const usage = { ...EMPTY_USAGE, adds: 7 }
    expect(gateFor('add_to_gio', { permission_id: 'p-add' }, { usage, permissions: perms }).ok).toBe(true)
    expect(gateFor('add_to_gio', { permission_id: 'p-spent' }, { usage, permissions: perms }).ok).toBe(false)
    expect(gateFor('add_to_gio', { permission_id: 'p-credits' }, { usage, permissions: perms }).ok).toBe(false)
    expect(gateFor('add_to_gio', { permission_id: 'made-up' }, { usage, permissions: perms }).ok).toBe(false)
  })
  it('always asks before credits, even on the first lookup', () => {
    const g = gateFor('find_contact_details', { candidate_id: 'c1', phone: false, permission_id: null }, { usage: EMPTY_USAGE, permissions: [] })
    expect(g.ok).toBe(false)
    if (!g.ok) expect(g.permission).toBe('credits')
    const ok = gateFor('find_contact_details', { permission_id: 'p1' }, { usage: EMPTY_USAGE, permissions: [{ id: 'p1', kind: 'credits', count: 3, left: 3, at: 'now' }] })
    expect(ok.ok).toBe(true)
  })
  it('leaves reads alone', () => {
    expect(gateFor('lookup_person', {}, { usage: EMPTY_USAGE, permissions: [] }).ok).toBe(true)
    expect(gateFor('find_people', {}, { usage: EMPTY_USAGE, permissions: [] }).ok).toBe(true)
  })
  it('spends a permission one use at a time and never below zero', () => {
    const perms: Permission[] = [{ id: 'p1', kind: 'credits', count: 2, left: 2, at: 'now' }]
    const once = spendPermission(perms, 'p1')
    expect(once[0].left).toBe(1)
    expect(spendPermission(spendPermission(once, 'p1'), 'p1')[0].left).toBe(0)
  })
})

describe('questions and answers', () => {
  const ask: PendingAsk = { kind: 'ask', id: 'tu-1', question: 'Spend 3 credits?', detail: null, permission: 'credits', count: 3, held: [] }
  it('reads the model\'s question and bounds the count', () => {
    expect(askFromInput({ question: ' Spend credits? ', detail: '', permission: 'credits', count: 3 })).toEqual({ question: 'Spend credits?', detail: null, permission: 'credits', count: 3 })
    expect(askFromInput({ question: 'Go on?', detail: null, permission: 'none', count: 9 }).count).toBeNull()
    expect(askFromInput({ question: 'More?', detail: null, permission: 'add', count: 500 }).count).toBe(50)
    expect(askFromInput({ question: '', detail: null, permission: 'bogus', count: null })).toEqual({ question: 'Go ahead?', detail: null, permission: 'none', count: null })
  })
  it('a yes gives a permission with the asked count; a no gives none and closes the matter', () => {
    const yes = answerResult(ask, { yes: true, text: null }, 'perm_1', 'now')
    expect(yes.permission).toEqual({ id: 'perm_1', kind: 'credits', count: 3, left: 3, at: 'now' })
    expect(JSON.parse(yes.content)).toMatchObject({ answer: 'yes', permission_id: 'perm_1', uses_left: 3 })
    const no = answerResult(ask, { yes: false, text: 'Not this month' }, 'perm_2', 'now')
    expect(no.permission).toBeNull()
    expect(JSON.parse(no.content)).toMatchObject({ answer: 'no', note: 'Not this month' })
    expect(no.content).toContain('do not ask again')
  })
  it('a plain question gives no permission on yes', () => {
    const plain: PendingAsk = { ...ask, permission: 'none', count: null }
    const yes = answerResult(plain, { yes: true, text: 'the first one' }, 'perm_3', 'now')
    expect(yes.permission).toBeNull()
    expect(JSON.parse(yes.content)).toEqual({ answer: 'yes', note: 'the first one' })
  })
})

describe('words', () => {
  it('labels steps in Gio\'s words, with names when it has them', () => {
    expect(stepLabel('lookup_person', { name: null }, names)).toBe('Checking whether Priya Raman is in Gio')
    expect(stepLabel('add_to_gio', { who: 'profile', target: 'job', job_id: 'job-1' }, names)).toBe('Adding Priya Raman to Head of Design')
    expect(stepLabel('add_to_gio', { who: 'candidate', candidate_id: 'c9', target: 'pool' }, names)).toBe('Adding the candidate to the talent pool')
    expect(stepLabel('add_to_gio', { who: 'profile', target: 'job', job_id: 'unknown' }, names)).toBe('Adding Priya Raman to the job')
    expect(stepLabel('find_people', { mode: 'prompt', prompt: 'Android engineers in Mexico' }, names)).toBe('Searching: Android engineers in Mexico')
    expect(stepLabel('find_people', { mode: 'similar' }, names)).toBe('Searching for people like Priya Raman')
    expect(stepLabel('find_contact_details', { phone: true }, names)).toBe('Finding a phone')
    expect(stepLabel('job_stages', { job_id: 'job-1' }, names)).toBe('Reading the plan of Head of Design')
  })
  it('sums a step up from what came back', () => {
    expect(stepDetail('lookup_person', {}, { exists: false }, names)).toBe('Not in Gio yet')
    expect(stepDetail('lookup_person', {}, { exists: true, candidate: { jobs: [{}, {}] } }, names)).toBe('In Gio, in 2 jobs')
    expect(stepDetail('add_to_gio', { target: 'job', job_id: 'job-1' }, { association: { action: 'added', fit: 'queued' } }, names)).toBe('Added; Gio Fit is scoring')
    expect(stepDetail('add_to_gio', { target: 'job', job_id: 'job-1' }, { association: { action: 'already_in_job' } }, names)).toBe('Already in Head of Design')
    expect(stepDetail('add_to_gio', { target: 'pool' }, { candidate_action: 'created' }, names)).toBe('Added to the talent pool')
    expect(stepDetail('find_people', {}, { counts: { total: 12, gio: 3 } }, names)).toBe('12 people found, 3 already in Gio')
    expect(stepDetail('find_people', {}, { counts: { total: 0 } }, names)).toBe('Nobody found')
    expect(stepDetail('find_contact_details', { phone: false }, { found: true }, names)).toBe('Contact details found')
    expect(stepDetail('find_contact_details', { phone: false }, { found: false, error: 'No credits left this cycle' }, names)).toBe('No credits left this cycle')
    expect(stepDetail('read_gio_fit', {}, { scored: 0 }, names)).toBe('No Gio Fit score yet')
  })
  it('never shows the provider\'s text for a lookup that did not go through', () => {
    expect(lookupErrorWords('CREDITS_EXHAUSTED', 200)).toBe('No credits left this cycle')
    expect(lookupErrorWords(null, 403)).toBe('Not allowed to spend credits on this candidate')
    expect(lookupErrorWords('SOMETHING_ELSE', 500)).toBe('The lookup did not go through')
  })
})

describe('prompt', () => {
  const ctx: AgentContext = {
    goal: 'Add them to the right job',
    person: {
      name: 'Priya Raman', headline: 'Head of Design at Clera', current_title: 'Head of Design', current_company: 'Clera',
      location_city: 'Mexico City', location_state: null, location_country: 'Mexico', about: null,
      experience: [], education: [], skills: ['Figma'], languages: [], open_to_work: false,
    },
    linkedin_url: 'https://www.linkedin.com/in/priya/',
    inGio: { id: 'c1', name: 'Priya Raman', email: null, url: '/candidates/c1', jobs: [{ job_id: 'job-1', job_title: 'Head of Design', stage_name: 'Screening', status: 'active', fit_score: 78 }] },
    dossiers: [],
    jobs: [job],
    today: '2026-12-18',
    userName: 'Allan',
  }
  it('lists jobs with their ids and must-haves marked', () => {
    const block = jobsBlock([job]).join('\n')
    expect(block).toContain('Head of Design (VG-7K3P) for Clera | id job-1')
    expect(block).toContain('Figma*')
    expect(block).toContain('Mexico City / Remote')
    expect(block).toContain('MXN 80000-110000 monthly')
    expect(jobsBlock([])[0]).toContain('none')
  })
  it('carries the rules Allan set and the context', () => {
    const p = agentSystemPrompt(ctx)
    expect(p).toContain('send messages, connection requests or InMails')
    expect(p).toContain('before spending credits')
    expect(p).toContain('sixth person')
    expect(p).toContain('Never invent')
    expect(p).toContain('IN GIO: yes, candidate id c1')
    expect(p).toContain('Gio Fit 78')
    expect(p).toContain('WORKING FOR: Allan')
    expect(p).toContain('TODAY: 2026-12-18')
    expect(p.toLowerCase()).not.toContain('apollo')
  })
  it('says when there is no profile and nobody found', () => {
    const p = agentSystemPrompt({ ...ctx, person: null, linkedin_url: null, inGio: null })
    expect(p).toContain('PROFILE: none')
    expect(p).toContain('IN GIO: not found yet')
  })
  it('opens with the goal', () => {
    expect(goalMessage('  Find designers ')).toBe('GOAL: Find designers\n\nWork on it now with the tools, then report.')
  })
})

describe('usage and output', () => {
  it('adds up tokens and stops at the caps', () => {
    let u = addUsage(EMPTY_USAGE, { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 5000, cache_creation_input_tokens: 300 }, 'claude-opus-5-5')
    expect(u).toMatchObject({ turns: 1, input: 1000, output: 200, cache_read: 5000, cache_write: 300, model: 'claude-opus-5-5' })
    expect(overCap(u)).toBe(false)
    u = { ...u, input: RUN_TOKEN_CAP }
    expect(overCap(u)).toBe(true)
    expect(overCap({ ...EMPTY_USAGE, turns: TURNS_PER_RUN })).toBe(true)
    expect(addUsage(EMPTY_USAGE, null, null).turns).toBe(1)
  })
  it('reads the report and the tool calls out of the model\'s content', () => {
    const content = [
      { type: 'thinking', thinking: '' },
      { type: 'text', text: ' Done: added Priya. ' },
      { type: 'tool_use', id: 'tu1', name: 'lookup_person', input: { name: 'Priya' } },
      { type: 'tool_use', id: 'tu2', name: 'ask_user' },
    ]
    expect(reportFrom(content)).toBe('Done: added Priya.')
    expect(toolUses(content)).toEqual([
      { id: 'tu1', name: 'lookup_person', input: { name: 'Priya' } },
      { id: 'tu2', name: 'ask_user', input: {} },
    ])
    expect(reportFrom('nope')).toBe('')
  })
  it('clips tool results', () => {
    expect(toolResultText({ a: 1 })).toBe('{"a":1}')
    expect(toolResultText('x'.repeat(7000), 100)).toMatch(/^x{100}\n\.\.\. \[cut\]$/)
  })
  it('shows the panel a run without its transcript', () => {
    const view = runView({
      id: 'r1', goal: 'g', status: 'waiting',
      steps: [{ id: 's1', kind: 'ask', label: 'Spend 3 credits?', detail: null, state: 'waiting', at: 'now' }],
      pending: { kind: 'ask', id: 'tu9', question: 'Spend 3 credits?', detail: 'Three lookups', permission: 'credits', count: 3, held: [{ type: 'tool_result', tool_use_id: 'x', content: 'secret' }] },
      report: null, error: null, usage: { ...EMPTY_USAGE, turns: 2, input: 1500, output: 300, adds: 1 }, created_at: 't0', finished_at: null,
    })
    expect(view.pending).toEqual({ id: 'tu9', question: 'Spend 3 credits?', detail: 'Three lookups', permission: 'credits', count: 3 })
    expect(JSON.stringify(view)).not.toContain('secret')
    expect(view.usage).toEqual({ turns: 2, tokens: 1800, adds: 1, lookups: 0 })
    expect(shouldContinue('running', null)).toBe(true)
    expect(shouldContinue('waiting', view.pending as never)).toBe(false)
    expect(shouldContinue('done', null)).toBe(false)
  })
})
