import { admin, json, linkCors, sign } from '../_shared/gioLink.ts'

// Delivers due outbox rows, signed. Backoff: 1m, 5m, 30m, 2h, 12h (then every 12h).
const BACKOFF_MIN = [1, 5, 30, 120, 720]
// A 409 from Gio Academy means "not yet" (the person is not a member there yet, GPR03): the row
// waits 12h without using up an attempt; the ATS also sends it again when they sign in.
const WAIT_MIN = 720

// Where a row goes is its target (integration_outbox.target):
//   gio_sales    Gio Sign events to Sales' sign-event; everything else (openings, job team) to ats-opening-event.
//   gio_academy  a hire sent to Gio Academy (person.hired, 2026-12-14) and the personal side of a
//                member's record (person.profile, 2026-12-15) to Academy's gio-events; the row's
//                payload is the whole signed body Academy reads. Academy's answer to a profile
//                (copied, kept, waiting, refused) is kept per person by academy_profile_answer.
// A target whose address isn't configured keeps its rows for later, without using up attempts.
// Runs overlap (every insert wakes one, pg_cron adds another every 5 minutes), so a row is
// claimed before it is posted: its next attempt is pushed CLAIM_MS ahead, and a run that finds
// the row already claimed leaves it alone. Without this a batch of inserts had every run post
// every row, and the second post of a message came back as an error (2026-12-15).
const CLAIM_MS = 90_000
const TARGETS: Record<string, { env: string; fn: (event: string | null) => string }> = {
  gio_sales: { env: 'GIO_SALES_URL', fn: (event) => (event?.startsWith('sign.') ? 'sign-event' : 'ats-opening-event') },
  gio_academy: { env: 'GIO_ACADEMY_URL', fn: () => 'gio-events' },
}

function parseJson(text: string): unknown {
  try { return JSON.parse(text) } catch { return { error: text.slice(0, 300) } }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: linkCors })
  const db = admin()
  const { data: rows } = await db.from('integration_outbox').select('id, target, event, payload, attempts, idempotency_key')
    .is('delivered_at', null).lte('next_attempt_at', new Date().toISOString())
    .order('created_at').limit(50)
  let ok = 0, failed = 0, waiting = 0
  for (const r of rows || []) {
    const target = TARGETS[r.target || 'gio_sales']
    const base = target ? (Deno.env.get(target.env) || '').replace(/\/+$/, '') : ''
    if (!target || !base) { waiting++; continue }
    const { data: claimed } = await db.from('integration_outbox')
      .update({ next_attempt_at: new Date(Date.now() + CLAIM_MS).toISOString() })
      .eq('id', r.id).is('delivered_at', null).lte('next_attempt_at', new Date().toISOString())
      .select('id')
    if (!claimed || claimed.length === 0) continue
    const body = JSON.stringify(r.payload)
    let err: string | null = null
    let status = 0
    let answer: unknown = null
    try {
      const res = await fetch(`${base}/functions/v1/${target.fn(r.event)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-gio-signature': await sign(body) },
        body,
        signal: AbortSignal.timeout(15_000),
      })
      status = res.status
      const text = await res.text()
      answer = parseJson(text)
      if (!res.ok) err = `HTTP ${res.status}: ${text.slice(0, 500)}`
    } catch (e) { err = String(e).slice(0, 500) }
    if (r.target === 'gio_academy' && r.event === 'person.profile' && status > 0) {
      await db.rpc('academy_profile_answer', { _key: r.idempotency_key, _status: status, _body: answer ?? {} })
    }
    if (!err) {
      ok++
      await db.from('integration_outbox').update({ delivered_at: new Date().toISOString(), attempts: r.attempts + 1, last_error: null }).eq('id', r.id)
    } else if (r.target === 'gio_academy' && status === 409) {
      waiting++
      const why = (answer as { error?: unknown } | null)?.error
      await db.from('integration_outbox').update({
        last_error: `Waiting: ${typeof why === 'string' ? why : 'not a member of Gio Academy yet'}`.slice(0, 500),
        next_attempt_at: new Date(Date.now() + WAIT_MIN * 60_000).toISOString(),
      }).eq('id', r.id)
    } else {
      failed++
      const attempts = r.attempts + 1
      const mins = BACKOFF_MIN[Math.min(attempts - 1, BACKOFF_MIN.length - 1)]
      await db.from('integration_outbox').update({
        attempts, last_error: err, next_attempt_at: new Date(Date.now() + mins * 60_000).toISOString(),
      }).eq('id', r.id)
    }
  }
  return json({ delivered: ok, failed, waiting })
})
