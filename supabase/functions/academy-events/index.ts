// Inbound: Gio Academy -> Gio ATS events (2026-12-14, Gio Academy docs/ia-v2.md 4.8).
// Academy's gio-outbox POSTs here, signed with GIO_LINK_SECRET over the raw body; auth is the
// signature, so gateway JWT verification is off (supabase/config.toml). A repeated key answers
// as the first time (integration_inbox). Body: { app: 'academy', idempotency_key, kind,
// occurred_at, payload }. Kinds:
//   person.joined  a hire sent with Send to Gio Academy signed in there: academy_hire_joined
//                  marks the hire (employee code, work email) and rings whoever sent it.
import { z } from 'npm:zod@3'
import { admin, inboxGet, inboxPut, json, linkCors, verify } from '../_shared/gioLink.ts'

const Body = z.object({
  app: z.literal('academy'),
  idempotency_key: z.string().min(1).max(200),
  kind: z.string().min(1).max(80),
  occurred_at: z.string().max(80).optional(),
  payload: z.record(z.unknown()).default({}),
})

// Refusals the sender has to fix, never retried.
const SENDER_CODES = new Set(['GAC04'])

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

  if (p.kind !== 'person.joined') {
    const body = { error: `Unknown kind ${p.kind}` }
    await inboxPut(db, p.idempotency_key, 'academy-events', body, 422)
    return json(body, 422)
  }
  const { data, error } = await db.rpc('academy_hire_joined', { _payload: p.payload })
  if (error) {
    console.error('academy_hire_joined failed', error)
    if (error.code && SENDER_CODES.has(error.code)) {
      const body = { error: error.message, code: error.code }
      await inboxPut(db, p.idempotency_key, 'academy-events', body, 422)
      return json(body, 422)
    }
    return json({ error: 'Could not record the event. Retry later.' }, 500)
  }
  const body = { ok: true, ...(data as Record<string, unknown>) }
  await inboxPut(db, p.idempotency_key, 'academy-events', body)
  return json(body)
})
