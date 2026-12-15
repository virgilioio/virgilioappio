// Inbound: Gio Academy -> Gio ATS events (2026-12-14, Gio Academy docs/ia-v2.md 4.8).
// Academy's gio-outbox POSTs here, signed with GIO_LINK_SECRET over the raw body; auth is the
// signature, so gateway JWT verification is off (supabase/config.toml). A repeated key answers
// as the first time (integration_inbox). Body: { app: 'academy', idempotency_key, kind,
// occurred_at, payload }. Kinds:
//   person.joined  a hire sent with Send to Gio Academy signed in there: academy_hire_joined
//                  marks the hire (employee code, work email) and rings whoever sent it.
//   person.setup_progress  where the joiner's setup plan stands (docs/ia-v2.md 4.9, 2026-12-14):
//                  academy_hire_setup_progress keeps done, total, the next item and the work
//                  email on academy_hires, for the Onboarding tab's "Setup in Gio Academy".
//   member.joined  someone invited to Academy by hand accepted (Academy 0017, 2026-12-15):
//                  academy_member_joined sends the ATS member's profile over at once, so the
//                  ATS learns they are in Academy and My profile starts opening there.
//   access.grant   Academy adds or changes a Virgilio person's Gio ATS membership (Academy 0018,
//                  2026-12-15, the identity bridge): { request_id, grant_id, org_id, email, role
//                  ('admin' | 'member' | null = remove), actor_email }. academy_access_grant
//                  answers { ok, outcome, detail, member_id }: ok false is a refusal with its
//                  reason (offboarding, the last admin, an address the ATS takes as external),
//                  answered 200 so Academy records it and doesn't retry.
import { z } from 'npm:zod@3'
import { admin, inboxGet, inboxPut, json, linkCors, verify } from '../_shared/gioLink.ts'

const Body = z.object({
  app: z.literal('academy'),
  idempotency_key: z.string().min(1).max(200),
  kind: z.string().min(1).max(80),
  occurred_at: z.string().max(80).optional(),
  payload: z.record(z.unknown()).default({}),
})

// Refusals the sender has to fix, never retried: no candidate id, no count, no email, no request
// id, not an ATS role, an Academy workspace not linked here.
const SENDER_CODES = new Set(['GAC04', 'GAC05', 'GAC06', 'GAC09', 'GAC10', 'GAC11'])
// Each kind's database function; anything else is refused for good (422).
const HANDLERS: Record<string, string> = {
  'person.joined': 'academy_hire_joined',
  'person.setup_progress': 'academy_hire_setup_progress',
  'member.joined': 'academy_member_joined',
  'access.grant': 'academy_access_grant',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: linkCors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const raw = await req.text()
  if (!(await verify(req, raw))) return json({ error: 'Invalid signature' }, 401)
  let parsed
  try { parsed = Body.safeParse(JSON.parse(raw)) } catch { return json({ error: 'Invalid JSON' }, 400) }
  if (!parsed.success) return json({ error: parsed.error.flatten() }, 400)
  const p = parsed.data
  const db = admin()
  const prior = await inboxGet(db, p.idempotency_key)
  if (prior) return prior

  const fn = HANDLERS[p.kind]
  if (!fn) {
    const body = { error: `Unknown kind ${p.kind}` }
    await inboxPut(db, p.idempotency_key, 'academy-events', body, 422)
    return json(body, 422)
  }
  const { data, error } = await db.rpc(fn, { _payload: p.payload })
  if (error) {
    console.error(`${fn} failed`, error)
    if (error.code && SENDER_CODES.has(error.code)) {
      const body = { error: error.message, code: error.code }
      await inboxPut(db, p.idempotency_key, 'academy-events', body, 422)
      return json(body, 422)
    }
    return json({ error: 'Could not record the event. Retry later.' }, 500)
  }
  // A handler that answers ok itself (access.grant) keeps its own; the rest answer ok.
  const body = { ok: true, ...(data as Record<string, unknown>) }
  await inboxPut(db, p.idempotency_key, 'academy-events', body)
  return json(body)
})
