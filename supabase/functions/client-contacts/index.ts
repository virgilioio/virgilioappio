/**
 * A client's people, for scheduling (customer contacts, 2026-12-28).
 *
 * The contacts saved in Gio ATS, plus the ones Gio Sales has for that client, so a
 * recruiter finds a customer without opening the CRM. Only a name, a title and an email
 * ever come over. Someone in both is one person: matched by the Gio Sales id, else by
 * email, and the match is remembered.
 *
 * POST { organization_id } -> { contacts, sales, sales_reached }
 *   contacts: client_contacts rows (live)
 *   sales: [{ id, name, title, email }] not saved in Gio ATS yet
 *   sales_reached: false when Gio Sales couldn't be asked (the saved ones still show)
 * Who: whoever client_contacts_access lets see that client's people.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { admin, sign } from '../_shared/gioLink.ts'
import { mergeSales, type SalesPerson } from './merge.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const UUID = /^[0-9a-f-]{36}$/i

/** The client's contacts in Gio Sales, or null when it can't be reached. */
async function salesPeople(companyId: string): Promise<SalesPerson[] | null> {
  const base = (Deno.env.get('GIO_SALES_URL') || '').replace(/\/+$/, '')
  if (!base) return null
  const body = JSON.stringify({ company_id: companyId })
  const ts = String(Math.floor(Date.now() / 1000))
  try {
    const res = await fetch(`${base}/functions/v1/ats-contacts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-gio-timestamp': ts, 'x-gio-signature': await sign(`${ts}.${body}`) },
      body,
      signal: AbortSignal.timeout(6_000),
    })
    if (!res.ok) {
      console.error('[client-contacts] Gio Sales answered', res.status)
      return null
    }
    const data = await res.json()
    return Array.isArray(data?.contacts) ? data.contacts : null
  } catch (e) {
    console.error('[client-contacts] Gio Sales unreachable:', (e as Error).message)
    return null
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const auth = req.headers.get('Authorization') || ''
  if (!auth.startsWith('Bearer ')) return json({ error: 'Sign in first.' }, 401)
  let organizationId = ''
  try {
    organizationId = String((await req.json())?.organization_id ?? '')
  } catch { /* refused below */ }
  if (!UUID.test(organizationId)) return json({ error: 'Which client?' }, 400)

  const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  })
  const { data: allowed, error: accessError } = await userClient.rpc('client_contacts_access', { _client: organizationId })
  if (accessError) return json({ error: "Couldn't load the contacts. Try again." }, 500)
  if (!allowed) return json({ error: "You can't see this client's contacts.", code: 'not_allowed' }, 403)

  const db = admin()
  const [{ data: org }, { data: rows, error }] = await Promise.all([
    db.from('organizations').select('sales_company_id').eq('id', organizationId).maybeSingle(),
    db.from('client_contacts')
      .select('id, organization_id, name, title, email, country, region, city, time_zone, sales_contact_id, archived_at')
      .eq('organization_id', organizationId)
      .order('name'),
  ])
  if (error) return json({ error: "Couldn't load the contacts. Try again." }, 500)

  const people = org?.sales_company_id ? await salesPeople(org.sales_company_id) : []
  const { contacts, sales, links } = mergeSales(rows ?? [], people ?? [])
  for (const l of links) {
    const { error: linkError } = await db
      .from('client_contacts').update({ sales_contact_id: l.sales_contact_id }).eq('id', l.id).is('sales_contact_id', null)
    if (linkError) console.error('[client-contacts] link', linkError.message)
  }
  return json({ contacts, sales, sales_reached: people !== null })
})
