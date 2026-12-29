/**
 * The people Gio ATS has saved for a client, for the company page in Gio Sales
 * (customer contacts, 2026-12-28). Gio Sales' ats-link asks; sales decides whether to
 * add someone as a contact there.
 *
 * POST { company_id } -> { people: [{ id, name, title, email, city, region, country, sales_contact_id }] }
 * Auth: x-gio-timestamp and x-gio-signature, the hex HMAC-SHA256 of
 * `${timestamp}.${rawBody}` with GIO_LINK_SECRET; older than 5 minutes is refused.
 */
import { admin, json, linkCors, tenantId, verify } from '../_shared/gioLink.ts'

const UUID = /^[0-9a-f-]{36}$/i

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: linkCors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const raw = await req.text()
  const ts = req.headers.get('x-gio-timestamp') || ''
  if (!/^\d{9,11}$/.test(ts) || Math.abs(Math.floor(Date.now() / 1000) - Number(ts)) > 300) {
    return json({ error: 'Request expired.' }, 401)
  }
  if (!(await verify(req, `${ts}.${raw}`))) return json({ error: 'Invalid signature' }, 401)
  let companyId = ''
  try {
    companyId = String(JSON.parse(raw).company_id ?? '')
  } catch { /* refused below */ }
  if (!UUID.test(companyId)) return json({ error: 'company_id required' }, 400)

  const db = admin()
  const { data: orgs, error: orgError } = await db
    .from('organizations').select('id').eq('tenant_id', tenantId()).eq('sales_company_id', companyId)
  if (orgError) return json({ error: "Couldn't read the client." }, 500)
  if (!orgs?.length) return json({ people: [] })
  const { data, error } = await db
    .from('client_contacts')
    .select('id, name, title, email, city, region, country, sales_contact_id')
    .in('organization_id', orgs.map((o) => o.id))
    .is('archived_at', null)
    .order('name')
    .limit(500)
  if (error) return json({ error: "Couldn't read the client's people." }, 500)
  return json({ people: data ?? [] })
})
