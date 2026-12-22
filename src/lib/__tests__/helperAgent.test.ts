import { describe, expect, it } from 'vitest'
import {
  AGENT_TOOLS,
  STRICT_OPTIONAL_MAX,
  optionalParams,
  EMPTY_USAGE,
  FREE_ADDS,
  RUN_COST_CAP,
  costUnits,
  TURNS_PER_RUN,
  addUsage,
  agentSystemPrompt,
  answerLine,
  answerResult,
  pageListFrom,
  OPENS_PER_DAY,
  opensCapText,
  collectPagesFrom,
  collectSearchUrl,
  collectedFrom,
  inGioMatchesFrom,
  inGioSummary,
  markInGio,
  collectSummary,
  collectResultFor,
  linkedinIdsInUrl,
  fitToOpens,
  needsBrowse,
  opensLeft,
  saveGate,
  saveOutcomesFrom,
  saveResultFor,
  saveRowsFrom,
  saveSummary,
  linkedinLookups,
  linkedinNameKey,
  linkedinSearchResult,
  linkedinSearchUrl,
  profileUrlOf,
  askFromInput,
  gateFor,
  goalMessage,
  jobsBlock,
  listRowsFrom,
  lookupErrorWords,
  NOTES_MAX,
  noteLines,
  overCap,
  pageNote,
  picksFrom,
  repliedResult,
  reportFrom,
  runView,
  shouldContinue,
  spendPermission,
  stepDetail,
  stepLabel,
  searchBrief,
  threadSummary,
  threadTitle,
  toolResultText,
  toolUses,
  userMessage,
  type AgentContext,
  type AgentJob,
  type Names,
  type PendingAsk,
  type Permission, listJobFrom, placesFrom,
  CONNECTS_PER_DAY, CONNECT_NOTE_MAX, MESSAGES_PER_DAY, OPENS_PER_HOUR, OPENS_PER_THREAD,
  alreadySent, approvedText, browserResultsFrom, clipText, cutText, fixText, wellFormed, browserStepDetail, browserStepLabel, capFor, closePendingBlocks, isBrowserTool, isSendTool, openableUrl, pageKindOf, pageResultText, pendingView, resultFor, sendPermission, sendStepDetail, sendStepLabel, sendTextFrom,
  type BrowserResult, type Pending,
  commentWithMentions, gioPageFrom, idList, moveSummary, rejectAnswerFrom, rejectCardFrom, rejectSummary, FREE_MOVES,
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
  it('have closed schemas, required names that exist, no union types (the API allows 16) and strict optionals within the limit', () => {
    for (const t of AGENT_TOOLS) {
      const schema = t.input_schema as { additionalProperties: boolean; properties: Record<string, unknown>; required: string[] }
      expect(schema.additionalProperties).toBe(false)
      for (const r of schema.required) expect(Object.keys(schema.properties)).toContain(r)
    }
    // Strict tools: at most 24 optional parameters in all, nested ones counted, or the request is refused (2026-12-18).
    const strictOptional = AGENT_TOOLS.filter((t) => t.strict).reduce((n, t) => n + optionalParams(t.input_schema), 0)
    expect(strictOptional).toBeLessThanOrEqual(STRICT_OPTIONAL_MAX)
    expect(AGENT_TOOLS.filter((t) => !t.strict).map((t) => t.name)).toEqual(['lookup_person', 'list_people', 'propose_criteria', 'continue_search', 'linkedin_search', 'remember_linkedin_id', 'save_people', 'collect_search', 'move_candidates', 'reject_candidates', 'restore_candidate', 'add_comment', 'add_tag'])
    expect(optionalParams({ type: 'object', properties: { a: { type: 'string' }, b: { type: 'array', items: { type: 'object', properties: { c: { type: 'string' } }, required: [] } } }, required: ['b'] })).toBe(2)
    // A nullable parameter (type ['string', 'null']) is a union; past 16 of them the request is refused (2026-12-18).
    const unions = JSON.stringify(AGENT_TOOLS).match(/"type":\[/g) ?? []
    expect(unions.length).toBe(0)
    expect(JSON.stringify(AGENT_TOOLS)).not.toContain('anyOf')
    expect(AGENT_TOOLS.map((t) => t.name)).toEqual([
      'lookup_person', 'list_open_jobs', 'job_brief', 'job_stages', 'read_gio_fit', 'add_to_gio', 'find_people', 'pick_people', 'find_contact_details', 'ask_user', 'list_people', 'propose_criteria', 'share_plan', 'link_search', 'continue_search', 'linkedin_search', 'remember_linkedin_id', 'save_people', 'collect_search',
      'open_page', 'read_page', 'click', 'type_text', 'scroll', 'send_connection', 'send_message',
      'move_candidates', 'reject_candidates', 'restore_candidate', 'add_comment', 'add_tag',
    ])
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
    expect(askFromInput({ question: ' Spend credits? ', detail: '', permission: 'credits', count: 3 })).toEqual({ question: 'Spend credits?', detail: null, permission: 'credits', count: 3, options: null, other_label: null })
    expect(askFromInput({ question: 'Go on?', detail: null, permission: 'none', count: 9 }).count).toBeNull()
    expect(askFromInput({ question: 'More?', detail: null, permission: 'add', count: 500 }).count).toBe(50)
    expect(askFromInput({ question: '', detail: null, permission: 'bogus', count: null })).toEqual({ question: 'Go ahead?', detail: null, permission: 'none', count: null, options: null, other_label: null })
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
    expect(p).toContain('Plan first, act on go')
    expect(p).toContain('in their own tab when it is one of those')
    expect(p).toContain('Type only into search boxes')
    expect(p).toContain('only send_connection and send_message')
    expect(p).toContain('Never click Connect, Message, Send')
    expect(p).toContain('OUTREACH NOTES')
    expect(p).toContain('which language to write in')
    expect(p).not.toContain('at most 200 characters')
    expect(p).toContain('never write to the same person twice')
    expect(p).toContain('before spending credits')
    expect(p).toContain('sixth person')
    expect(p).toContain('PAGE NOW')
    expect(p).toContain('pick_people')
    expect(p).toContain('mode "job"')
    expect(p).toContain('Pick only people in the search\'s places')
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

describe('messages in a thread', () => {
  it('starts every message with what is in front of the recruiter', () => {
    expect(pageNote({ kind: 'profile', title: null, person_name: 'Priya Raman', person_line: 'Head of Design at Clera', in_gio_name: 'Priya Raman' })).toBe('PAGE NOW: LinkedIn profile of Priya Raman (Head of Design at Clera); in Gio as Priya Raman.')
    expect(pageNote({ kind: 'profile', title: null, person_name: null, person_line: null, in_gio_name: null })).toBe('PAGE NOW: LinkedIn profile of a person Gio has not read yet; not found in Gio yet.')
    expect(pageNote({ kind: 'search', title: 'designer mexico', person_name: null, person_line: null, in_gio_name: null })).toBe('PAGE NOW: a LinkedIn search: designer mexico.')
    expect(pageNote({ kind: 'gio', title: null, person_name: null, person_line: null, in_gio_name: null })).toBe('PAGE NOW: Gio ATS itself.')
    expect(pageNote(null)).toContain('nothing open')
  })
  it('puts the tagged briefs between the page and the words', () => {
    const m = userMessage('  Who fits @Head of Design? ', { kind: 'none', title: null, person_name: null, person_line: null, in_gio_name: null }, ['JOB: Head of Design | id job-1'])
    expect(m.split('\n')[0]).toContain('PAGE NOW')
    expect(m).toContain('TAGGED JOB BRIEF\nJOB: Head of Design | id job-1')
    expect(m.endsWith('MESSAGE: Who fits @Head of Design?')).toBe(true)
  })
  it('tells Gio what the recruiter did in the panel meanwhile', () => {
    const m = userMessage('Now the next five', null, [], ['Saved 5 people to Head of Design at Screening', '  '])
    expect(m).toContain('SINCE YOUR LAST ANSWER (done by the recruiter in the panel, not by you):\n- Saved 5 people to Head of Design at Screening')
    expect(noteLines([])).toEqual([])
    expect(noteLines(Array.from({ length: 20 }, (_, i) => `n${i}`))).toHaveLength(NOTES_MAX + 1)
  })
  it('a typed reply closes a question without a permission', () => {
    const r = JSON.parse(repliedResult('  Only the ones in Mexico  '))
    expect(r).toMatchObject({ answer: 'replied', note: 'Only the ones in Mexico' })
    expect(r.rule).toContain('No permission was granted')
  })
  it('titles a thread with its first words', () => {
    expect(threadTitle('Add Priya to the right job')).toBe('Add Priya to the right job')
    expect(threadTitle('Find five senior Android engineers in Mexico and add the best three to the Android job')).toBe('Find five senior Android engineers in Mexico and add the...')
    expect(threadTitle('x'.repeat(80))).toBe('x'.repeat(60) + '...')
  })
})

describe('lists', () => {
  const rows = listRowsFrom([
    { key: 'a', name: 'Ana Ruiz', title: 'Designer', company: 'Kavak', location: 'Mexico City', lane: 'gio', candidate_id: 'c1', linkedin_url: null, match_score: 82.4, country: 'Mexico', in_place: false },
    { key: 'b', name: '  Luis   Mora ', title: null, company: null, location: null, lane: 'apollo', candidate_id: null, linkedin_url: 'https://www.linkedin.com/in/luis/', match_score: null },
    { name: 'No key' },
  ])
  it('cleans the rows and keeps the keys', () => {
    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatchObject({ key: 'a', name: 'Ana Ruiz', match_score: 82, candidate_id: 'c1', country: 'Mexico', in_place: false })
    expect(rows[1]).toMatchObject({ key: 'b', name: 'Luis Mora', lane: 'apollo', match_score: null, country: null, in_place: null })
    expect(rows[2].key).toBe('row-2')
    expect(listRowsFrom('nope')).toEqual([])
  })
  it('keeps only picks that name a row, once each, with a short why', () => {
    const { title, picks } = picksFrom({ title: ' Top three ', picks: [{ key: 'b', why: 'Fintech design lead' }, { key: 'zzz', why: 'made up' }, { key: 'b', why: 'again' }, { key: 'a', why: null }] }, rows)
    expect(title).toBe('Top three')
    expect(picks).toEqual([{ key: 'b', why: 'Fintech design lead' }, { key: 'a', why: null }])
    expect(picksFrom({ picks: 'x' }, rows).picks).toEqual([])
  })
  it('words the new steps', () => {
    expect(stepLabel('job_brief', { job_id: 'job-1' }, names)).toBe('Reading Head of Design')
    expect(stepDetail('job_brief', {}, { active: 12, stages: 5 }, names)).toBe('12 active candidates, 5 stages')
    expect(stepLabel('pick_people', {}, names)).toBe('Picking people')
    expect(stepDetail('pick_people', {}, { picked: 3 }, names)).toBe('3 picked')
    expect(stepDetail('pick_people', {}, { picked: 0 }, names)).toBe('Nobody picked')
  })
  it('a search for a job is named for the job and counts people outside its places', () => {
    expect(stepLabel('find_people', { mode: 'job', job_id: 'job-1' }, names)).toBe('Searching for Head of Design')
    expect(stepDetail('find_people', { mode: 'job' }, { counts: { total: 12, gio: 3, outside: 9 } }, names)).toBe('12 people found, 3 already in Gio, 9 outside the places')
    const tool = AGENT_TOOLS.find((t) => t.name === 'find_people')!
    expect((tool.input_schema.properties as Record<string, { enum?: string[] }>).mode.enum).toEqual(['job', 'similar', 'prompt'])
    expect(Object.keys(tool.input_schema.properties as object)).toContain('job_id')
    expect(tool.input_schema.required).toEqual(['mode'])
    expect(listJobFrom({ id: 'job-1', title: 'Head of Design', job_code: 'VG-7K3P' })).toEqual({ id: 'job-1', title: 'Head of Design', job_code: 'VG-7K3P' })
    expect(listJobFrom({ title: 'no id' })).toBeNull()
    expect(placesFrom(['United States', 'Canada', 7, ''])).toEqual(['United States', 'Canada'])
  })
})

describe('usage and output', () => {
  it('adds up tokens and stops at the caps', () => {
    let u = addUsage(EMPTY_USAGE, { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 5000, cache_creation_input_tokens: 300 }, 'claude-opus-5-5')
    expect(u).toMatchObject({ turns: 1, input: 1000, output: 200, cache_read: 5000, cache_write: 300, model: 'claude-opus-5-5' })
    expect(overCap(u)).toBe(false)
    u = { ...u, input: RUN_COST_CAP }
    expect(overCap(u)).toBe(true)
    // The SDR conversation that stopped at 800k counted tokens: by cost it used about a ninth.
    const sdr = { ...EMPTY_USAGE, turns: 24, input: 54, output: 8319, cache_read: 702826, cache_write: 120496 }
    expect(overCap(sdr)).toBe(false)
    expect(costUnits(sdr)).toBeLessThan(RUN_COST_CAP / 8)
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
      turns: [{ n: 1, text: 'Find designers', jobs: [], at: 't0', reply: 'Here are five.' }, { n: 2, text: 'Add the first two', jobs: [{ id: 'job-1', title: 'Head of Design', job_code: null }], at: 't1', reply: null }],
      steps: [{ id: 's1', kind: 'ask', label: 'Spend 3 credits?', detail: null, state: 'waiting', at: 'now', turn: 2 }, { id: 's0', kind: 'tool', label: 'old', detail: null, state: 'done', at: 'then' }],
      pending: { kind: 'ask', id: 'tu9', question: 'Spend 3 credits?', detail: 'Three lookups', permission: 'credits', count: 3, held: [{ type: 'tool_result', tool_use_id: 'x', content: 'secret' }] },
      report: null, error: null, usage: { ...EMPTY_USAGE, turns: 2, input: 1500, output: 300, adds: 1 }, created_at: 't0', finished_at: null,
    })
    expect(view.pending).toEqual({ kind: 'ask', id: 'tu9', question: 'Spend 3 credits?', detail: 'Three lookups', permission: 'credits', count: 3, options: null, other_label: null })
    expect(JSON.stringify(view)).not.toContain('secret')
    expect(view.usage).toEqual({ turns: 2, tokens: 1800, adds: 1, lookups: 0, opens: 0, connects: 0, messages: 0 })
    expect(view.title).toBe('Find designers')
    expect(view.turns).toHaveLength(2)
    expect(view.report).toBe('Here are five.')
    expect(view.steps.map((s) => s.turn)).toEqual([2, 1])
    expect(threadSummary({ id: 'r1', goal: 'g', status: 'done', steps: [], pending: null, report: null, error: null, usage: null, created_at: 't0', finished_at: null, turns: view.turns })).toMatchObject({ title: 'Find designers', messages: 2 })
    expect(shouldContinue('running', null)).toBe(true)
    expect(shouldContinue('waiting', view.pending as never)).toBe(false)
    expect(shouldContinue('done', null)).toBe(false)
  })
})

describe('browser tools (phase 2)', () => {
  const names: Names = { person: 'Priya Raman', jobs: { 'job-1': 'Head of Design' }, opened: 'Diego Luna', elements: { 12: 'Show all 24 experiences', 31: 'Next' } }

  it('opens only https addresses on linkedin.com (Recruiter included) and app.gogio.io', () => {
    expect(openableUrl('https://www.linkedin.com/in/priya-raman/#about')).toBe('https://www.linkedin.com/in/priya-raman/')
    expect(openableUrl('https://www.linkedin.com/talent/search?x=1')).toBe('https://www.linkedin.com/talent/search?x=1')
    expect(openableUrl('https://app.gogio.io/jobs/abc')).toBe('https://app.gogio.io/jobs/abc')
    expect(openableUrl('http://www.linkedin.com/in/x')).toBeNull()
    expect(openableUrl('https://evil.com/linkedin.com')).toBeNull()
    expect(openableUrl('https://apollo.io/people')).toBeNull()
    expect(openableUrl(42)).toBeNull()
  })
  it('knows a page by its address', () => {
    expect(pageKindOf('https://www.linkedin.com/in/priya/')).toBe('profile')
    expect(pageKindOf('https://www.linkedin.com/search/results/people/?keywords=x')).toBe('search')
    expect(pageKindOf('https://www.linkedin.com/talent/profile/123')).toBe('recruiter')
    expect(pageKindOf('https://www.linkedin.com/feed/')).toBe('linkedin')
    expect(pageKindOf('https://app.gogio.io/')).toBe('gio')
    expect(pageKindOf('nope')).toBe('other')
    expect(isBrowserTool('click')).toBe(true)
    expect(isBrowserTool('send_message')).toBe(false)
    expect(isSendTool('send_connection')).toBe(true)
  })
  it('keeps the caps on opens and sends, in words that say what to do', () => {
    const usage = { ...EMPTY_USAGE, opens: OPENS_PER_THREAD }
    expect(capFor('open_page', usage, { opensLastHour: 0, opensToday: 0, connectsToday: 0, messagesToday: 0 })).toContain(`${OPENS_PER_THREAD} profiles`)
    expect(capFor('open_page', EMPTY_USAGE, { opensLastHour: OPENS_PER_HOUR, opensToday: OPENS_PER_HOUR, connectsToday: 0, messagesToday: 0 })).toContain('last hour')
    expect(capFor('open_page', EMPTY_USAGE, { opensLastHour: 3, opensToday: 3, connectsToday: 99, messagesToday: 99 })).toBeNull()
    expect(capFor('send_connection', EMPTY_USAGE, { opensLastHour: 0, opensToday: 0, connectsToday: CONNECTS_PER_DAY, messagesToday: 0 })).toContain('tomorrow')
    expect(capFor('send_connection', EMPTY_USAGE, { opensLastHour: 0, opensToday: 0, connectsToday: CONNECTS_PER_DAY - 1, messagesToday: 0 })).toBeNull()
    expect(capFor('send_message', EMPTY_USAGE, { opensLastHour: 0, opensToday: 0, connectsToday: 0, messagesToday: MESSAGES_PER_DAY })).toContain('messages')
    expect(capFor('read_page', usage, { opensLastHour: 999, opensToday: 999, connectsToday: 999, messagesToday: 999 })).toBeNull()
    expect(capFor('open_page', EMPTY_USAGE, { opensLastHour: 10, opensToday: OPENS_PER_DAY, connectsToday: 0, messagesToday: 0 })).toContain('24 hours')
  })
  it('allows more per conversation than per hour, and a daily ceiling over both (1.3.5)', () => {
    expect(OPENS_PER_THREAD).toBe(60)
    expect(OPENS_PER_DAY).toBe(150)
    expect(OPENS_PER_DAY).toBeGreaterThan(OPENS_PER_HOUR)
    expect(opensCapText(EMPTY_USAGE, { opensLastHour: 0, opensToday: 0 })).toBeNull()
    expect(opensCapText({ ...EMPTY_USAGE, opens: 60 }, { opensLastHour: 0, opensToday: 0 })).toContain('new conversation')
  })
  it('labels browser steps and sums them up', () => {
    expect(browserStepLabel('open_page', { url: 'https://www.linkedin.com/in/diego/' }, names)).toBe('Opening a LinkedIn profile')
    expect(browserStepLabel('open_page', { url: 'https://www.linkedin.com/search/results/people/' }, names)).toBe('Opening a LinkedIn search')
    expect(browserStepLabel('open_page', { url: 'https://www.linkedin.com/talent/x' }, names)).toBe('Opening LinkedIn Recruiter')
    expect(browserStepLabel('open_page', { url: 'https://app.gogio.io/jobs' }, names)).toBe('Opening Gio')
    expect(browserStepLabel('click', { ref: 12 }, names)).toBe('Clicking "Show all 24 experiences"')
    expect(browserStepLabel('click', { ref: 99 }, names)).toBe('Clicking')
    expect(browserStepLabel('type_text', { ref: 2, text: 'android engineer mexico', submit: true }, names)).toBe('Typing "android engineer mexico"')
    expect(browserStepLabel('scroll', { direction: 'end' }, names)).toBe('Scrolling to the end')
    expect(stepLabel('scroll', { direction: 'down' }, names)).toBe('Scrolling down')
    expect(stepLabel('send_connection', { note: 'x' }, names)).toBe('Connection request to Diego Luna')
    expect(stepLabel('send_message', { text: 'x' }, { ...names, opened: null })).toBe('Message to this person')
    const profile: BrowserResult = { id: 'b1', ok: true, page: { url: 'https://www.linkedin.com/in/diego/', title: 'Diego Luna | LinkedIn', kind: 'profile', text: '', elements: [], checkpoint: false, person: { name: 'Diego Luna', current_title: 'Head of Design', current_company: 'Acme' } }, error: null, code: null, note: null }
    expect(browserStepDetail(profile)).toBe('Diego Luna · Head of Design at Acme')
    expect(browserStepDetail({ ...profile, page: { ...profile.page!, kind: 'search', person: null, title: 'Search | LinkedIn' } })).toBe('Search')
    expect(browserStepDetail({ id: 'b2', ok: false, page: null, error: 'x', code: 'CHECKPOINT', note: null })).toBe('LinkedIn asked for a check')
    expect(browserStepDetail({ id: 'b3', ok: false, page: null, error: 'The tab is gone.', code: null, note: null })).toBe('The tab is gone.')
    expect(sendStepLabel('connect', 'Diego Luna')).toBe('Connection request to Diego Luna')
    expect(sendStepDetail('connect', { id: 's', ok: true, page: null, error: null, code: null, note: 'sent' })).toBe('Request sent')
    expect(sendStepDetail('message', { id: 's', ok: true, page: null, error: null, code: null, note: 'no_button' })).toBe('No Message button on this profile')
    expect(sendStepDetail('connect', { id: 's', ok: true, page: null, error: null, code: null, note: 'pending' })).toBe('A request was already pending')
    expect(sendStepDetail('connect', { id: 's', ok: false, page: null, error: 'Lost the tab', code: null, note: null })).toBe('Lost the tab')
  })
  it('reads the extension\'s answers, checked, and answers every call', () => {
    const results = browserResultsFrom([
      { id: 'b1', ok: true, page: { url: 'https://www.linkedin.com/in/diego/', title: 'Diego', kind: 'profile', text: 'hello', elements: [{ ref: 1, role: 'button', label: '  Connect  ', write: true }, { ref: 'x' }, { ref: 2, role: 'link', label: 'About', href: '/about' }], person: { name: 'Diego Luna' } } },
      { id: 'b2', ok: false, error: 'Nope', code: 'TAB_GONE' },
      { nope: true },
      'junk',
    ])
    expect(results).toHaveLength(2)
    expect(results[0].page?.elements).toEqual([
      { ref: 1, role: 'button', label: 'Connect', href: null, write: true },
      { ref: 2, role: 'link', label: 'About', href: '/about', write: false },
    ])
    expect(results[0].page?.kind).toBe('profile')
    expect(results[1]).toMatchObject({ ok: false, error: 'Nope', code: 'TAB_GONE', page: null })
    expect(browserResultsFrom('x')).toEqual([])
    const missing = resultFor({ id: 'b9', name: 'click', input: {} }, results)
    expect(missing.ok).toBe(false)
    expect(missing.code).toBe('NO_ANSWER')
    expect(resultFor({ id: 'b1', name: 'open_page', input: {} }, results).id).toBe('b1')
  })
  it('hands the model the page as text with numbered elements, and the person on a profile', () => {
    const result: BrowserResult = {
      id: 'b1', ok: true, error: null, code: null, note: null,
      page: {
        url: 'https://www.linkedin.com/in/diego/', title: 'Diego Luna | LinkedIn', kind: 'profile', checkpoint: false,
        text: 'Diego Luna\nHead of Design at Acme\nMexico City',
        elements: [{ ref: 1, role: 'button', label: 'Connect', href: null, write: true }, { ref: 2, role: 'button', label: 'Show all 24 experiences', href: null, write: false }],
        person: { name: 'Diego Luna', headline: 'Head of Design', current_title: 'Head of Design', current_company: 'Acme', location_city: 'Mexico City', location_state: null, location_country: 'Mexico', about: null, experience: [], education: [], skills: [], languages: [], open_to_work: false },
      },
    }
    const text = pageResultText(result, { id: 'c1', name: 'Diego Luna', jobs: [{ job_title: 'Head of Design', stage_name: 'Screening', status: 'active' }] })
    expect(text).toContain('PAGE: https://www.linkedin.com/in/diego/')
    expect(text).toContain('KIND: profile')
    expect(text).toContain('IN GIO: yes, candidate id c1 (Diego Luna); in: Head of Design (Screening) active')
    expect(text).toContain('Name: Diego Luna')
    expect(text).toContain('[1] button "Connect" (writes to someone: not clickable; use the send tools)')
    expect(text).toContain('[2] button "Show all 24 experiences"')
    expect(pageResultText({ ...result, page: { ...result.page!, kind: 'search', person: null } }, null)).not.toContain('IN GIO')
    expect(pageResultText({ ...result, page: { ...result.page!, person: null } }, null)).toContain('IN GIO: not found')
    const cut = pageResultText({ ...result, page: { ...result.page!, text: 'x'.repeat(30_000) } }, null, 12_000)
    expect(cut.length).toBeLessThan(13_000)
    expect(cut).toContain('[cut]')
    expect(cut).toContain('[2] button')
    expect(JSON.parse(pageResultText({ id: 'b', ok: false, page: null, error: 'LinkedIn asked for a check.', code: 'CHECKPOINT', note: null }, null))).toMatchObject({ error: 'LinkedIn asked for a check.' })
    expect(JSON.parse(pageResultText({ id: 'b', ok: false, page: null, error: 'Gone', code: 'TAB_GONE', note: null }, null))).toEqual({ error: 'Gone', code: 'TAB_GONE' })
    expect(JSON.parse(pageResultText({ id: 'b', ok: true, page: null, error: null, code: null, note: 'Scrolled' }, null))).toEqual({ ok: true, note: 'Scrolled' })
  })
  it('closes whatever waits when the recruiter writes instead', () => {
    const held = [{ type: 'tool_result' as const, tool_use_id: 'h1', content: 'kept' }]
    const browser: Pending = { kind: 'browser', calls: [{ id: 'b1', name: 'click', input: { ref: 1 } }, { id: 'b2', name: 'scroll', input: {} }], held }
    const blocks = closePendingBlocks(browser, 'wait, stop')
    expect(blocks.map((b) => b.tool_use_id)).toEqual(['h1', 'b1', 'b2'])
    expect(blocks[1].is_error).toBe(true)
    expect(blocks[1].content).toContain('Cancelled')
    const send: Pending = { kind: 'send', id: 's1', action: 'connect', person_name: 'Diego', linkedin_url: 'https://www.linkedin.com/in/diego/', candidate_id: null, text: 'Hi', held }
    const sb = closePendingBlocks(send, 'no, not him')
    expect(sb.map((b) => b.tool_use_id)).toEqual(['h1', 's1'])
    expect(JSON.parse(sb[1].content)).toMatchObject({ answer: 'skipped', note: 'no, not him' })
    const ask: Pending = { kind: 'ask', id: 'a1', question: 'Go?', detail: null, permission: 'none', count: null, held }
    expect(JSON.parse(closePendingBlocks(ask, 'hm')[1].content)).toMatchObject({ answer: 'replied' })
  })
  it('shows the panel what waits: browser steps without held results, a draft with its limit', () => {
    const held = [{ type: 'tool_result' as const, tool_use_id: 'h1', content: 'secret' }]
    const b = pendingView({ kind: 'browser', calls: [{ id: 'b1', name: 'open_page', input: { url: 'https://www.linkedin.com/in/x/' } }], held })
    expect(b).toEqual({ kind: 'browser', calls: [{ id: 'b1', name: 'open_page', input: { url: 'https://www.linkedin.com/in/x/' } }] })
    expect(JSON.stringify(b)).not.toContain('secret')
    const s = pendingView({ kind: 'send', id: 's1', action: 'connect', person_name: 'Diego Luna', linkedin_url: 'u', candidate_id: 'c1', text: 'Hi Diego', held })
    expect(s).toEqual({ kind: 'send', id: 's1', action: 'connect', person_name: 'Diego Luna', linkedin_url: 'u', text: 'Hi Diego', max: CONNECT_NOTE_MAX, version: null })
    expect(JSON.stringify(s)).not.toContain('secret')
    expect(pendingView(null)).toBeNull()
    expect(shouldContinue('running', { kind: 'browser', calls: [], held: [] })).toBe(false)
  })
})

describe('outreach (phase 2b)', () => {
  it('a send needs the card unless a live send permission covers it', () => {
    const perms: Permission[] = [{ id: 'p-send', kind: 'send', count: 5, left: 2, at: 'now' }, { id: 'p-add', kind: 'add', count: 5, left: 5, at: 'now' }, { id: 'p-used', kind: 'send', count: 1, left: 0, at: 'now' }]
    expect(sendPermission({ permission_id: 'p-send' }, perms)?.id).toBe('p-send')
    expect(sendPermission({ permission_id: 'p-add' }, perms)).toBeNull()
    expect(sendPermission({ permission_id: 'p-used' }, perms)).toBeNull()
    expect(sendPermission({}, perms)).toBeNull()
    expect(askFromInput({ question: 'Send the other 7?', detail: null, permission: 'send', count: 7 })).toMatchObject({ permission: 'send', count: 7 })
    const ask: PendingAsk = { kind: 'ask', id: 'a', question: 'Send the other 7?', detail: null, permission: 'send', count: 7, held: [] }
    expect(answerResult(ask, { yes: true, text: null }, 'perm_9', 'now').permission).toMatchObject({ kind: 'send', count: 7, left: 7 })
  })
  it('keeps the text inside LinkedIn\'s limits and takes the recruiter\'s edit over the draft', () => {
    expect(sendTextFrom('connect', { note: '  Hi Diego, ' + 'x'.repeat(300) })).toHaveLength(CONNECT_NOTE_MAX)
    expect(sendTextFrom('connect', { note: '   ' })).toBe('')
    expect(sendTextFrom('message', { text: 'Hello\r\nthere' })).toBe('Hello\nthere')
    expect(sendTextFrom('message', { note: 'wrong field' })).toBe('')
    expect(approvedText('connect', '  Edited note ', 'Draft')).toBe('Edited note')
    expect(approvedText('connect', '', 'Draft')).toBe('Draft')
    expect(approvedText('connect', null, 'y'.repeat(350))).toHaveLength(CONNECT_NOTE_MAX)
    // A Premium note of 296 characters goes whole (it was cut at 200 before 2026-12-19).
    expect(CONNECT_NOTE_MAX).toBe(300)
    expect(approvedText('connect', null, 'y'.repeat(296))).toHaveLength(296)
    expect(sendStepDetail('connect', { id: 'x', ok: true, page: null, error: null, code: null, note: 'too_long:200' })).toBe("Too long for this account's 200-character note; nothing was sent")
  })
  it('never writes to the same person twice in a conversation', () => {
    const sent = [{ action: 'connect', linkedin_url: 'https://www.linkedin.com/in/diego/' }]
    expect(alreadySent(sent, 'https://www.linkedin.com/in/diego/', 'connect')).toBe(true)
    expect(alreadySent(sent, 'https://www.linkedin.com/in/diego/', 'message')).toBe(false)
    expect(alreadySent(sent, 'https://www.linkedin.com/in/ana/', 'connect')).toBe(false)
    expect(alreadySent(undefined, 'https://www.linkedin.com/in/diego/', 'connect')).toBe(false)
    expect(alreadySent(sent, null, 'connect')).toBe(false)
  })
})

describe('safe text (a half emoji ended a conversation, 2026-12-18)', () => {
  const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/
  const text = 'VP of Marketing \u{1F680} | B2B SaaS \u{1F4C8}\u{1F1F2}\u{1F1FD} growth'

  it('cuts on whole characters at every position', () => {
    for (let n = 0; n <= text.length + 1; n += 1) {
      const cut = cutText(text, n)
      expect(lone.test(cut)).toBe(false)
      expect(cut.length).toBeLessThanOrEqual(n)
      expect(text.startsWith(cut)).toBe(true)
      expect(lone.test(clipText(text, n))).toBe(false)
    }
  })

  it('takes out half characters and keeps whole ones', () => {
    expect(fixText('a\uD83D')).toBe('a')
    expect(fixText('\uDE80b')).toBe('b')
    expect(fixText('ok \u{1F680}')).toBe('ok \u{1F680}')
    const deep = wellFormed({ a: 'x\uD83D', b: ['\uDE80y', 3, null], c: { d: 'fine \u{1F680}' } })
    expect(deep).toEqual({ a: 'x', b: ['y', 3, null], c: { d: 'fine \u{1F680}' } })
    expect(() => JSON.parse(JSON.stringify(deep))).not.toThrow()
  })

  it('a page cut in the middle of an emoji reads well formed', () => {
    const big = ('Angela Hoidas \u{1F680} '.repeat(2000))
    for (let room = 3000; room < 3030; room += 1) {
      const r = { id: 'b1', ok: true, page: { url: 'https://www.linkedin.com/in/angela/', title: 'Angela', kind: 'profile' as const, text: big, elements: [], checkpoint: false, person: null }, error: null, code: null, note: null }
      const out = pageResultText(r, null, room)
      expect(lone.test(out)).toBe(false)
    }
  })
})

describe('choices and people read off a page (2026-12-18)', () => {
  const ask = (input: Record<string, unknown>) => {
    const q = askFromInput(input)
    return { kind: 'ask' as const, id: 't1', question: q.question, detail: q.detail, permission: q.permission, count: q.count, options: q.options, other_label: q.other_label, held: [] }
  }

  it('puts the one Recommended row first and keeps at most five', () => {
    const q = askFromInput({
      question: 'Which job is this search for?',
      permission: 'none',
      options: [
        { label: 'No job' },
        { label: 'Senior Designer', value: 'j1', recommended: true, detail: 'VG-7K3P · Acme' },
        { label: 'Product Designer', value: 'j2', recommended: true },
        { label: 'a' }, { label: 'b' }, { label: 'c' },
      ],
      other_label: 'Another job...',
    })
    expect(q.options?.length).toBe(5)
    expect(q.options?.[0]).toMatchObject({ label: 'Senior Designer', value: 'j1', recommended: true })
    expect(q.options?.filter((o) => o.recommended).length).toBe(1)
    expect(q.other_label).toBe('Another job...')
  })

  it('never turns a permission question into a choice', () => {
    const q = askFromInput({ question: 'Spend 3 credits?', permission: 'credits', count: 3, options: [{ label: 'x' }] })
    expect(q.options).toBeNull()
  })

  it('gives the model the picked row and its value, and none when nothing was picked', () => {
    const a = ask({ question: 'Which job?', permission: 'none', options: [{ label: 'Senior Designer', value: 'j1', recommended: true }, { label: 'No job' }] })
    const chose = answerResult(a, { yes: true, text: null, choice: 0 }, 'p', 'now')
    expect(JSON.parse(chose.content)).toMatchObject({ answer: 'chose', label: 'Senior Designer', value: 'j1' })
    expect(chose.permission).toBeNull()
    expect(answerLine(a, { yes: true, text: null, choice: 1 })).toBe('Chose: No job')
    expect(JSON.parse(answerResult(a, { yes: false, text: null, choice: null }, 'p', 'now').content).answer).toBe('none')
  })

  it('lists only people with a LinkedIn profile address, once each, with Gio\'s reasons as picks', () => {
    const list = pageListFrom({
      title: 'Designers in Mexico',
      people: [
        { name: 'Priya Raman', linkedin_url: 'https://www.linkedin.com/in/priya/?trk=x', title: 'Designer', why: 'Fintech, 6 years' },
        { name: 'Priya again', linkedin_url: 'https://mx.linkedin.com/in/priya' },
        { name: 'No link', linkedin_url: 'https://example.com/in/x' },
        { name: 'Ana', linkedin_url: 'https://www.linkedin.com/talent/profile/AEMA' },
      ],
    }, 'page_1', 'https://www.linkedin.com/search/results/people/?keywords=designer', null)
    expect(list.rows.map((r) => r.linkedin_url)).toEqual(['https://www.linkedin.com/in/priya', 'https://www.linkedin.com/talent/profile/AEMA'])
    expect(list.picks).toEqual([{ key: 'p1', why: 'Fintech, 6 years' }])
    expect(list.source).toBe('page')
    expect(list.counts.total).toBe(2)
    expect(profileUrlOf('http://www.linkedin.com/in/x')).toBeNull()
  })

  it('has the new tools', () => {
    const names = AGENT_TOOLS.map((t) => t.name)
    expect(names).toContain('list_people')
    expect(names).toContain('link_search')
  })
})

describe('judgment in the instructions (2026-12-18)', () => {
  it('says where to search, when to ask and to share a plan', () => {
    const p = agentSystemPrompt({ goal: 'x', person: null, linkedin_url: null, inGio: null, dossiers: [], jobs: [], today: '2026-12-18', userName: 'Allan' })
    expect(p).toContain('it cannot filter by current or past employer')
    expect(p).toContain('Requests that name employers')
    expect(p).toContain('Ask when it matters')
    expect(p).toContain('starts with share_plan')
    expect(p).toContain('end with list_people')
  })
})

describe('LinkedIn and Recruiter filters (2026-12-18)', () => {
  it('names match without case, accents or punctuation', () => {
    expect(linkedinNameKey('Ciudad de México')).toBe('ciudad de mexico')
    expect(linkedinNameKey('  Mercado   Libre, Inc. ')).toBe('mercado libre inc')
  })

  it('puts what the workspace knows in the address and the rest under needs', () => {
    const s = linkedinSearchUrl(
      {
        keywords: '("Android" OR "Kotlin") AND fintech',
        title: 'Senior',
        network: ['2nd', '3rd', 'bogus'],
        locations: ['Mexico City', 'Guadalajara'],
        current_companies: ['Rappi'],
        past_companies: ['Mercado Libre', 'Rappi'],
        profile_languages: ['ES', 'english'],
      },
      { geo: { 'mexico city': '102361989' }, company: { rappi: '3778150' } },
    )
    const u = new URL(s.url)
    expect(u.origin + u.pathname).toBe('https://www.linkedin.com/search/results/people/')
    expect(u.searchParams.get('keywords')).toBe('("Android" OR "Kotlin") AND fintech')
    expect(u.searchParams.get('titleFreeText')).toBe('Senior')
    expect(JSON.parse(u.searchParams.get('network')!)).toEqual(['S', 'O'])
    expect(JSON.parse(u.searchParams.get('geoUrn')!)).toEqual(['102361989'])
    expect(JSON.parse(u.searchParams.get('currentCompany')!)).toEqual(['3778150'])
    expect(JSON.parse(u.searchParams.get('pastCompany')!)).toEqual(['3778150'])
    expect(JSON.parse(u.searchParams.get('profileLanguage')!)).toEqual(['es'])
    expect(s.needs).toEqual([
      { kind: 'geo', name: 'Guadalajara', filter: 'Locations' },
      { kind: 'company', name: 'Mercado Libre', filter: 'Past company' },
    ])
    expect(s.filters).toBe('2nd, 3rd \u00b7 Title: Senior \u00b7 Mexico City \u00b7 Current: Rappi \u00b7 Past: Rappi \u00b7 Profile in es')
    expect(s.used).toEqual([{ kind: 'geo', key: 'mexico city' }, { kind: 'company', key: 'rappi' }, { kind: 'company', key: 'rappi' }])
    const r = linkedinSearchResult(s)
    expect(r.needs).toHaveLength(2)
    expect(String(r.next)).toContain('remember_linkedin_id')
  })

  it('a search with nothing known is a plain keyword search', () => {
    const s = linkedinSearchUrl({ keywords: 'sdr', locations: ['Bogotá'] }, {})
    expect(new URL(s.url).searchParams.get('geoUrn')).toBeNull()
    expect(s.filters).toBeNull()
    expect(s.needs).toEqual([{ kind: 'geo', name: 'Bogotá', filter: 'Locations' }])
    expect(linkedinLookups({ locations: ['Bogotá'], current_companies: ['Deel'], past_companies: ['deel'] })).toEqual([
      { kind: 'geo', key: 'bogota' },
      { kind: 'company', key: 'deel' },
    ])
  })

  it('reads the numbers back from a search address, current and past companies alike', () => {
    const url = 'https://www.linkedin.com/search/results/people/?geoUrn=%5B%22102361989%22%5D&pastCompany=%5B%2211111%22%2C%2222222%22%5D&currentCompany=%5B%223778150%22%5D'
    expect(linkedinIdsInUrl(url, 'geo')).toEqual(['102361989'])
    expect(linkedinIdsInUrl(url, 'company')).toEqual(['3778150', '11111', '22222'])
    expect(linkedinIdsInUrl(url, 'school')).toEqual([])
    expect(linkedinIdsInUrl('https://evil.example/?geoUrn=["1"]', 'geo')).toEqual([])
  })

  it('the list card carries the filters it ran with', () => {
    const list = pageListFrom({ title: 'SDRs', filters: ' 2nd ·  Mexico City ', people: [{ name: 'Ana', linkedin_url: 'https://www.linkedin.com/in/ana' }] }, 'p', null, null)
    expect(list.filters).toBe('2nd · Mexico City')
  })

  it('tells Gio to use the filters, Boolean and Recruiter\'s column, and never Recruiter\'s writes', () => {
    const p = agentSystemPrompt({ goal: 'x', person: null, linkedin_url: null, inGio: null, dossiers: [], jobs: [], today: '2026-12-18', userName: 'Allan' })
    expect(p).toContain('linkedin_search makes the address')
    expect(p).toContain('Boolean')
    expect(p).toContain('A LinkedIn Recruiter search')
    expect(p).toContain('Save to project')
    expect(p).toContain('a filter\'s own field')
  })
})

describe('saving people in full (2026-12-18)', () => {
  const list = pageListFrom({
    title: 'SDRs',
    people: [
      { name: 'Ana', linkedin_url: 'https://www.linkedin.com/in/ana', why: 'Deel' },
      { name: 'Luis', linkedin_url: 'https://www.linkedin.com/in/luis' },
      { name: 'Diego', linkedin_url: 'https://www.linkedin.com/in/diego', why: 'Rippling' },
    ],
  }, 'page_1', null, null)

  it('takes the picks by default, the keys asked for otherwise, once each', () => {
    expect(saveRowsFrom(list, undefined).map((r) => r.name)).toEqual(['Ana', 'Diego'])
    expect(saveRowsFrom(list, ['p2', 'p2', 'nope']).map((r) => r.name)).toEqual(['Luis'])
    expect(needsBrowse({ key: 'a', name: 'A', linkedin_url: 'https://www.linkedin.com/in/a', title: null, company: null, location: null, candidate_id: null })).toBe(true)
    expect(needsBrowse({ key: 'a', name: 'A', linkedin_url: 'https://www.linkedin.com/in/a', title: null, company: null, location: null, candidate_id: 'c1' })).toBe(false)
  })

  it('opens only as many profiles as the limits leave; people in Gio need none', () => {
    const rows = [
      { key: 'a', name: 'A', linkedin_url: 'https://www.linkedin.com/in/a', title: null, company: null, location: null, candidate_id: null },
      { key: 'b', name: 'B', linkedin_url: null, title: null, company: null, location: null, candidate_id: 'c2' },
      { key: 'c', name: 'C', linkedin_url: 'https://www.linkedin.com/in/c', title: null, company: null, location: null, candidate_id: null },
    ]
    const { rows: taken, held } = fitToOpens(rows, 1)
    expect(taken.map((r) => r.key)).toEqual(['a', 'b'])
    expect(held.map((r) => r.key)).toEqual(['c'])
    expect(opensLeft({ ...EMPTY_USAGE, opens: 55 }, { opensLastHour: 0, opensToday: 0 })).toBe(5)
    expect(opensLeft({ ...EMPTY_USAGE, opens: 0 }, { opensLastHour: 58, opensToday: 58 })).toBe(2)
    expect(opensLeft({ ...EMPTY_USAGE, opens: 0 }, { opensLastHour: 0, opensToday: 145 })).toBe(5)
    expect(opensLeft({ ...EMPTY_USAGE, opens: 61 }, { opensLastHour: 0, opensToday: 0 })).toBe(0)
  })

  it('more than the free adds needs a yes that covers the rest', () => {
    expect(saveGate(3, { ...EMPTY_USAGE, adds: 0 }, [], null).ok).toBe(true)
    const no = saveGate(8, { ...EMPTY_USAGE, adds: 2 }, [], null)
    expect(no.ok).toBe(false)
    if (no.ok === false) expect(no.count).toBe(5)
    const p = { id: 'perm1', kind: 'add' as const, count: 5, left: 5, at: 'now' }
    expect(saveGate(8, { ...EMPTY_USAGE, adds: 2 }, [p], 'perm1').ok).toBe(true)
    expect(saveGate(9, { ...EMPTY_USAGE, adds: 2 }, [p], 'perm1').ok).toBe(false)
  })

  it('reads the extension\'s outcomes and sums them up in plain words', () => {
    const note = JSON.stringify({ outcomes: [
      { key: 'p1', name: 'Ana', status: 'saved', resume: 'stored', browsed: true, error: null },
      { key: 'p3', name: 'Diego', status: 'saved', resume: 'none', browsed: true, error: null },
      { key: 'p2', name: 'Luis', status: 'already', resume: 'kept', browsed: false, error: null },
      { key: 'p4', name: 'Eva', status: 'failed', resume: null, browsed: true, error: 'The job is closed.' },
      { key: 'p5', name: 'Zoe', status: 'not_run', resume: null, browsed: false, error: null },
      { key: 'bad', status: 'maybe' },
    ] })
    const o = saveOutcomesFrom(note)
    expect(o).toHaveLength(5)
    expect(saveSummary(o, 'Senior SDR')).toBe('Saved 2 to Senior SDR \u00b7 1 already there \u00b7 1 without a resume \u00b7 1 could not be saved \u00b7 1 not reached')
    const r = saveResultFor(o, [], 2, 'Senior SDR')
    expect(r.without_resume).toEqual(['Diego'])
    expect(r.failed).toEqual([{ name: 'Eva', error: 'The job is closed.' }])
    expect(r.not_reached).toEqual(['Zoe'])
    expect(String(r.held_back)).toContain('2 more')
    const next = saveResultFor(o.filter((x) => x.status !== 'not_run'), ['p9', 'p10'], 0, 'Senior SDR')
    expect(String(next.next)).toContain('["p9","p10"]')
    expect(saveOutcomesFrom('not json')).toEqual([])
  })

  it('tells Gio to save lists in full, never through add_to_gio', () => {
    const p = agentSystemPrompt({ goal: 'x', person: null, linkedin_url: null, inGio: null, dossiers: [], jobs: [], today: '2026-12-18', userName: 'Allan' })
    expect(p).toContain('save_people, never add_to_gio')
  })

  describe('collect_search (1.3.5)', () => {
    it('takes only LinkedIn people searches, without their page number', () => {
      expect(collectSearchUrl('https://www.linkedin.com/search/results/people/?keywords=sdr&page=3')).toBe('https://www.linkedin.com/search/results/people/?keywords=sdr')
      expect(collectSearchUrl('https://linkedin.com/search/results/people?geoUrn=%5B%22101%22%5D#x')).toBe('https://www.linkedin.com/search/results/people/?geoUrn=%5B%22101%22%5D')
      expect(collectSearchUrl('https://www.linkedin.com/search/results/companies/?keywords=x')).toBeNull()
      expect(collectSearchUrl('https://www.linkedin.com/talent/search?x=1')).toBeNull()
      expect(collectSearchUrl('https://evil.com/search/results/people/')).toBeNull()
      expect(collectSearchUrl(42)).toBeNull()
    })
    it('reads 3 pages unless told, never more than 5', () => {
      expect(collectPagesFrom(undefined)).toBe(3)
      expect(collectPagesFrom(null)).toBe(3)
      expect(collectPagesFrom(9)).toBe(5)
      expect(collectPagesFrom(0)).toBe(1)
      expect(collectPagesFrom(2)).toBe(2)
    })
    it('keeps people with a profile address once each, and reads the pages and why it stopped', () => {
      const note = JSON.stringify({
        pages: 2,
        stopped: null,
        people: [
          { name: 'Ana Torres', linkedin_url: 'https://www.linkedin.com/in/ana-torres/?miniProfileUrn=x', title: 'SDR at Kavak', location: 'Mexico City', snippet: 'Current: SDR at Kavak' },
          { name: 'Ana Torres', linkedin_url: 'https://www.linkedin.com/in/ana-torres', title: 'dup', location: null, snippet: null },
          { name: 'LinkedIn Member', linkedin_url: 'https://www.linkedin.com/search/results/people/', title: null, location: null, snippet: null },
          { name: '', linkedin_url: 'https://www.linkedin.com/in/x', title: null, location: null, snippet: null },
          { name: 'Luis P\u00e9rez', linkedin_url: 'https://www.linkedin.com/in/luis', title: null, location: 'Guadalajara', snippet: null },
        ],
      })
      const got = collectedFrom(note)
      expect(got.pages).toBe(2)
      expect(got.people.map((p) => p.linkedin_url)).toEqual(['https://www.linkedin.com/in/ana-torres', 'https://www.linkedin.com/in/luis'])
      expect(collectedFrom('nope')).toEqual({ people: [], pages: 0, stopped: null })
    })
    it('makes a card of up to 50 and hands the model one short line a person', () => {
      const people = Array.from({ length: 60 }, (_, i) => ({ name: `P ${i}`, linkedin_url: `https://www.linkedin.com/in/p${i}`, title: 'AE', location: 'CDMX', snippet: i === 0 ? 'Past: Clip' : null }))
      const collected = collectedFrom(JSON.stringify({ people, pages: 5 }))
      expect(collected.people.length).toBe(50)
      const list = pageListFrom({ title: 'AEs', filters: '2nd \u00b7 CDMX', people: collected.people }, 'page_1', 'https://www.linkedin.com/search/results/people/?keywords=ae', null)
      expect(list.rows.length).toBe(50)
      const res = collectResultFor(list, collected, 5) as { rows: string[]; summary: string; project_id: string; next: string }
      expect(res.project_id).toBe('page_1')
      expect(res.summary).toBe('50 people from 5 pages')
      expect(res.rows[0]).toBe('p1 | P 0 | AE | CDMX | Past: Clip')
      expect(res.next).toContain('pick_people')
      expect(JSON.stringify(res).length).toBeLessThan(6000)
    })
    it('says when the search ran out, and what to do when nobody came', () => {
      const empty = pageListFrom({ title: 'x', people: [] }, 'page_2', null, null)
      expect(collectSummary(0, 1)).toBe('Nobody on the search')
      expect(collectSummary(0, 0)).toBe('The search did not load')
      expect(collectSummary(1, 1)).toBe('1 person from 1 page')
      expect((collectResultFor(empty, { people: [], pages: 1, stopped: null }, 3) as { next: string }).next).toContain('Loosen')
    })
    it('offers collect_search to the model, non-strict, and points searches at it', () => {
      const t = AGENT_TOOLS.find((x) => x.name === 'collect_search')!
      expect(t).toBeTruthy()
      expect(t.strict).toBe(false)
      expect(agentSystemPrompt({ goal: 'x', person: null, linkedin_url: null, inGio: null, dossiers: [], jobs: [], today: '2026-12-19', userName: 'Allan' })).toContain('collect_search')
      expect(stepLabel('collect_search', { pages: 4 }, names)).toBe('Reading 4 pages of the search in the background')
    })
  })

  describe('people already in Gio (1.3.6)', () => {
    const C1 = '11111111-1111-4111-8111-111111111111'
    const C2 = '22222222-2222-4222-8222-222222222222'
    const people = [
      { name: 'Ana', linkedin_url: 'https://www.linkedin.com/in/ana' },
      { name: 'Luis', linkedin_url: 'https://www.linkedin.com/in/luis' },
      { name: 'Eva', linkedin_url: 'https://www.linkedin.com/in/eva' },
    ]
    const job = { id: 'job-1', title: 'SDR', job_code: 'VG-7K3P' }
    it('keeps only matches for rows on the list, once each, with real ids', () => {
      const list = pageListFrom({ people }, 'page_1', null, job)
      const got = inGioMatchesFrom({ people: [
        { key: 'p1', candidate_id: C1, in_job: true },
        { key: 'p1', candidate_id: C2, in_job: false },
        { key: 'p9', candidate_id: C2, in_job: false },
        { key: 'p2', candidate_id: 'nope', in_job: false },
        { key: 'p3', candidate_id: C2 },
      ] }, list)
      expect(got).toEqual([{ key: 'p1', candidate_id: C1, in_job: true }, { key: 'p3', candidate_id: C2, in_job: false }])
      expect(inGioMatchesFrom(null, list)).toEqual([])
      expect(inGioMatchesFrom({ people: 'x' }, list)).toEqual([])
    })
    it('marks the rows, counts them and tells the model', () => {
      const list = markInGio(pageListFrom({ people }, 'page_1', null, job), [{ key: 'p1', candidate_id: C1, in_job: true }, { key: 'p3', candidate_id: C2, in_job: false }])
      expect(list.rows.map((r) => [r.lane, r.candidate_id, r.in_job ?? null])).toEqual([['gio', C1, true], [null, null, null], ['gio', C2, false]])
      expect(list.counts.gio).toBe(2)
      expect(inGioSummary(list)).toBe('2 already in Gio (1 in the job)')
      const res = collectResultFor(list, { people: [], pages: 1, stopped: null }, 1) as { rows: string[]; summary: string; next: string }
      expect(res.summary).toBe('3 people from 1 page \u00b7 2 already in Gio (1 in the job)')
      expect(res.rows[0]).toBe('p1 | Ana | already in the job')
      expect(res.rows[1]).toBe('p2 | Luis')
      expect(res.rows[2]).toBe('p3 | Eva | in Gio')
      expect(res.next).toContain('already in Gio')
    })
    it('says nothing when nobody is in Gio, and no job means no in-the-job', () => {
      const plain = pageListFrom({ people }, 'page_1', null, null)
      expect(markInGio(plain, [])).toBe(plain)
      expect(inGioSummary(plain)).toBeNull()
      const noJob = markInGio(plain, [{ key: 'p2', candidate_id: C1, in_job: true }])
      expect(noJob.rows[1].in_job).toBeNull()
      expect(inGioSummary(noJob)).toBe('1 already in Gio')
    })
  })

  describe('the extension\'s whole answer reaches the reader (1.3.7)', () => {
    // The Dec 19 search: the extension read 3 pages, the server kept 200 characters of the
    // answer, and the broken JSON read as "The search did not load".
    const people = Array.from({ length: 50 }, (_, i) => ({
      name: `Sales Person ${i}`,
      linkedin_url: `https://www.linkedin.com/in/sales-person-${i}-abcdef`,
      title: 'Sales Development Representative at Deel | Helping companies hire anywhere',
      location: 'Buenos Aires Province, Argentina',
      snippet: 'Current: Sales Development Representative at Deel',
    }))
    it('reads a 50-person search through the same path the server uses', () => {
      const note = JSON.stringify({ people, pages: 5, stopped: null })
      expect(note.length).toBeGreaterThan(10_000)
      const [r] = browserResultsFrom([{ id: 'tu1', ok: true, page: null, error: null, code: null, note }])
      const got = collectedFrom(r.note)
      expect(got.pages).toBe(5)
      expect(got.people.length).toBe(50)
      expect(collectSummary(got.people.length, got.pages)).toBe('50 people from 5 pages')
    })
    it('reads a save of many people the same way', () => {
      const outcomes = people.slice(0, 20).map((p, i) => ({ key: `p${i + 1}`, name: p.name, status: 'saved', resume: 'stored', browsed: true, error: null }))
      const [r] = browserResultsFrom([{ id: 'tu2', ok: true, page: null, error: null, code: null, note: JSON.stringify({ outcomes }) }])
      expect(saveOutcomesFrom(r.note).length).toBe(20)
    })
    it('still shows only a short note as a line', () => {
      const long = 'x'.repeat(5000)
      const [r] = browserResultsFrom([{ id: 'tu3', ok: true, page: null, error: null, code: null, note: long }])
      expect((browserStepDetail(r) ?? '').length).toBeLessThanOrEqual(201)
      expect(pageResultText(r, null).length).toBeLessThan(400)
    })
    it('reads the visible page when the background read comes back empty', () => {
      const empty = pageListFrom({ people: [] }, 'page_9', null, null)
      expect((collectResultFor(empty, { people: [], pages: 0, stopped: null }, 3) as { next: string }).next).toContain('list_people')
      expect((collectResultFor(empty, { people: [], pages: 1, stopped: null }, 3) as { next: string }).next).toContain('Loosen')
    })
  })

  describe('conversations continue Find searches (2026-12-19)', () => {
    const names = { person: 'Priya Raman', jobs: {} }
    it('offers continue_search as a tool outside the strict budget', () => {
      const t = AGENT_TOOLS.find((x) => x.name === 'continue_search')
      expect(t).toBeTruthy()
      expect(t?.strict).toBe(false)
      expect(t?.input_schema.required).toEqual(['project_id'])
    })
    it('tells the model how to go on with a tagged search', () => {
      const b = searchBrief({ project_id: 'p1', name: 'SDRs in Mexico', job: { id: 'j1', title: 'SDR', job_code: 'VG-7K3P' }, places: ['Mexico'] })
      expect(b).toContain('project_id p1')
      expect(b).toContain('VG-7K3P')
      expect(b).toContain('continue_search')
      expect(searchBrief({ project_id: 'p2', name: 'Designers', job: null, places: [] })).toContain('Filed under no job')
    })
    it('puts tagged searches in the message under their own header', () => {
      const m = userMessage('more like these', null, [], [], ['"SDRs" (project_id p1)'])
      expect(m).toContain('TAGGED SEARCH')
      expect(m).not.toContain('TAGGED JOB BRIEF')
      expect(m.indexOf('TAGGED SEARCH')).toBeLessThan(m.indexOf('MESSAGE:'))
    })
    it('names the step in words and counts what came in', () => {
      expect(stepLabel('continue_search', { project_id: 'p1' }, names)).toBe('Running the search again')
      expect(stepDetail('continue_search', { project_id: 'p1' }, { counts: { total: 12, gio: 3 } }, names)).toBe('12 people found, 3 already in Gio')
      expect(stepDetail('continue_search', { project_id: 'p1' }, { error: 'This search is not one you can open.' }, names)).toBe('This search is not one you can open.')
    })
    it('the prompt says never to start a new search for a tagged one', () => {
      expect(agentSystemPrompt({ goal: '', person: null, linkedin_url: null, inGio: null, dossiers: [], jobs: [], today: '2026-12-19', userName: null })).toContain('TAGGED SEARCH')
    })
  })
})

describe('acting in Gio ATS (2026-12-21)', () => {
  const A = '11111111-1111-4111-8111-111111111111'
  const B = '22222222-2222-4222-8222-222222222222'
  const C = '33333333-3333-4333-8333-333333333333'
  const R1 = '44444444-4444-4444-8444-444444444444'
  const R2 = '55555555-5555-4555-8555-555555555555'
  const T1 = '66666666-6666-4666-8666-666666666666'
  const T2 = '77777777-7777-4777-8777-777777777777'
  const preview = {
    job_id: 'job-1', job_title: 'Head of Sales', sender: 'allan@virgilio.tech', morning_at: '2026-12-22T15:00:00Z', default_template_id: T1,
    reasons: [{ id: R1, name: 'Not enough experience' }, { id: R2, name: 'Salary expectations' }],
    templates: [{ id: T1, name: 'General', subject: 'Your application', reason_id: null }, { id: T2, name: 'Salary', subject: 'About pay', reason_id: R2 }],
    people: [
      { candidate_id: A, name: 'Priya Raman', email: 'p@x.com', stage_name: 'Screen', status: 'active', in_job: true, upcoming_interviews: 1 },
      { candidate_id: B, name: 'Leo Ortiz', email: 'l@x.com', stage_name: 'Screen', status: 'rejected', in_job: true, upcoming_interviews: 0 },
      { candidate_id: C, name: 'Ana Ruiz', email: null, stage_name: null, status: 'active', in_job: false, upcoming_interviews: 0 },
    ],
  }

  it('keeps ids that are uuids, once, and at most 50', () => {
    expect(idList([A, A.toUpperCase(), 'nope', 3, B])).toEqual([A, B])
    expect(idList('x')).toEqual([])
  })

  it('builds the rejection card: sets aside who can\'t be rejected, matches the reason by words and picks its template', () => {
    const c = rejectCardFrom(preview, { job_id: 'job-1', reason: 'salary', email: 'soon' })
    expect(c.ok).toBe(true)
    if (!c.ok) return
    expect(c.card.people.map((p) => p.name)).toEqual(['Priya Raman'])
    expect(c.card.people[0].upcoming_interviews).toBe(1)
    expect(c.card.skipped).toEqual([{ name: 'Leo Ortiz', why: 'already rejected' }, { name: 'Ana Ruiz', why: 'not in this job' }])
    expect(c.card.reason_id).toBe(R2)
    expect(c.card.template_id).toBe(T2)
    expect(c.card.email).toBe('soon')
  })

  it('falls back to the default template, and to no email without a sender', () => {
    const c = rejectCardFrom(preview, { reason_id: 'made-up' })
    expect(c.ok && c.card.reason_id).toBe(null)
    expect(c.ok && c.card.template_id).toBe(T1)
    expect(c.ok && c.card.email).toBe('morning')
    const none = rejectCardFrom({ ...preview, sender: null }, { email: 'soon' })
    expect(none.ok && none.card.email).toBe('none')
  })

  it('refuses a card with nobody to reject, saying why', () => {
    const c = rejectCardFrom({ ...preview, people: [preview.people[1]] }, {})
    expect(c).toEqual({ ok: false, why: 'None of them can be rejected here: Leo Ortiz (already rejected).' })
  })

  it('takes only what the card offered from the answer', () => {
    const c = rejectCardFrom(preview, {})
    if (!c.ok) throw new Error('card')
    expect(rejectAnswerFrom({ candidate_ids: [B], reason_id: R1 }, c.card)).toEqual({ ok: false, why: 'Pick at least one person.' })
    expect(rejectAnswerFrom({ candidate_ids: [A], reason_id: 'x' }, c.card)).toEqual({ ok: false, why: 'Pick a reason.' })
    expect(rejectAnswerFrom({ candidate_ids: [A], reason_id: R1, email: 'soon' }, c.card)).toEqual({ ok: false, why: 'Pick the email to send, or choose not to email.' })
    expect(rejectAnswerFrom({ candidate_ids: [A, B], reason_id: R1, email: 'soon', template_id: T1, note: ' Thanks ' }, c.card))
      .toEqual({ ok: true, candidate_ids: [A], reason_id: R1, template_id: T1, email: 'soon', note: 'Thanks' })
    expect(rejectAnswerFrom({ candidate_ids: [A], reason_id: R1, email: 'soon', template_id: T1 }, { ...c.card, sender: null })).toMatchObject({ ok: true, email: 'none' })
  })

  it('lets five moves through, then asks', () => {
    const state = { usage: { ...EMPTY_USAGE, moves: FREE_MOVES - 2 }, permissions: [] as Permission[] }
    expect(gateFor('move_candidates', { candidate_ids: [A, B] }, state).ok).toBe(true)
    const g = gateFor('move_candidates', { candidate_ids: [A, B, C] }, state)
    expect(g.ok).toBe(false)
  })

  it('tags teammates by full name or a first name only one of them has', () => {
    const team = [{ id: A, name: 'Priya Raman' }, { id: B, name: 'Leo Ortiz' }, { id: C, name: 'Leo Paz' }]
    const r = commentWithMentions('@Priya Raman please check. Leo too', ['Priya Raman', 'Leo', 'Nobody'], team)
    expect(r.content).toBe(`@[Priya Raman](user:${A}) please check. Leo too`)
    expect(r.unmatched).toEqual(['Leo', 'Nobody'])
    const first = commentWithMentions('Can @priya look?', ['Priya'], team)
    expect(first.content).toBe(`Can @[Priya Raman](user:${A}) look?`)
    expect(commentWithMentions('Strong profile', ['Leo Ortiz'], team).content).toBe(`@[Leo Ortiz](user:${B}) Strong profile`)
  })

  it('reads the job and candidate from a Gio ATS address, and only from Gio ATS', () => {
    expect(gioPageFrom(`https://app.gogio.io/jobs/${A}/candidates/${B}?tab=job`)).toEqual({ job_id: A, candidate_id: B })
    expect(gioPageFrom(`https://app.gogio.io/jobs/${A}`)).toEqual({ job_id: A, candidate_id: null })
    expect(gioPageFrom(`https://app.gogio.io/candidates/${B}`)).toEqual({ job_id: null, candidate_id: B })
    expect(gioPageFrom(`https://evil.example/jobs/${A}`)).toBeNull()
    expect(gioPageFrom('https://app.gogio.io/inbox')).toBeNull()
  })

  it('names the Gio ATS page in PAGE NOW', () => {
    const line = pageNote({ kind: 'gio', title: null, person_name: null, person_line: null, in_gio_name: null, gio: { job_id: A, candidate_id: B, job_title: 'Head of Sales', candidate_name: 'Priya Raman' } })
    expect(line).toBe(`PAGE NOW: Gio ATS, the candidate Priya Raman (candidate id ${B}) in the job Head of Sales (job id ${A}).`)
  })

  it('sums up moves and rejections in plain words', () => {
    expect(moveSummary(3, 'Interview', 1, 0, 1)).toBe('Moved 3 to Interview \u00b7 1 already in Interview \u00b7 1 needs a scorecard first')
    expect(moveSummary(0, 'Interview', 0, 2, 0)).toBe('2 couldn\u2019t be moved')
    expect(rejectSummary(2, 1, 'morning')).toBe('Rejected 2 people \u00b7 emails go out tomorrow at 9:00 \u00b7 1 couldn\u2019t be rejected')
    expect(rejectSummary(1, 0, 'none')).toBe('Rejected 1 person \u00b7 no email')
  })
})
