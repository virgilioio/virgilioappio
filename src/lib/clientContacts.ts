import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabaseClient'
import { countryCodeFor } from '@/lib/places'
import { formatInTimeZone } from '@/lib/timezoneFormat'

/* ------------------------------------------------------------------ *
 * Customer contacts (2026-12-28): the people at a client who take part
 * in interviews without an account. Saved here with their place and time
 * zone; the ones Gio Sales already has show up by themselves (name, title
 * and email only). Written only through client_contact_save and
 * client_contact_set_archived.
 * ------------------------------------------------------------------ */

// client_contacts and its functions aren't in the generated types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any

export interface JobClient {
  id: string
  name: string
}

export interface ClientContact {
  id: string
  name: string
  title: string | null
  email: string
  country: string | null
  region: string | null
  city: string | null
  time_zone: string
  sales_contact_id?: string | null
}

/** Someone Gio Sales has for the client who isn't saved here yet, so there's no time zone. */
export interface SalesPerson {
  id: string
  name: string
  title: string | null
  email: string
}

export type ClientPerson = { kind: 'saved'; contact: ClientContact } | { kind: 'sales'; person: SalesPerson }

export interface ClientPeople {
  contacts: ClientContact[]
  sales: SalesPerson[]
  /** False when Gio Sales couldn't be asked; the saved ones still show. */
  sales_reached: boolean
}

/** interviewer: named to the candidate. guest: gets the invite. */
export type CustomerRole = 'interviewer' | 'guest'
export interface InterviewCustomer {
  contact: ClientContact
  role: CustomerRole
}

export const clientPeopleKey = (clientId: string) => ['client-contacts', clientId]

/** Its own key: ['job-client', id] is src/hooks/useJobClient.ts, which keeps another shape
 *  and is already in the cache when the sheet opens from a profile. */
export const interviewClientKey = (jobId: string | null | undefined) => ['interview-client', jobId]

/** The job's client, when it's a customer (never Virgilio's own jobs). */
export function useJobClient(jobId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: interviewClientKey(jobId),
    enabled: enabled && !!jobId,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<JobClient | null> => {
      const { data, error } = await db
        .from('jobs').select('client:organizations(id, name, org_kind, is_internal)').eq('id', jobId).maybeSingle()
      if (error) throw error
      const c = Array.isArray(data?.client) ? data.client[0] : data?.client
      return c && c.org_kind === 'client' && !c.is_internal ? { id: c.id, name: c.name } : null
    },
  })
}

export function useClientPeople(clientId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: clientPeopleKey(clientId ?? ''),
    enabled: enabled && !!clientId,
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<ClientPeople> => {
      const { data, error } = await supabase.functions.invoke('client-contacts', { body: { organization_id: clientId } })
      if (error) throw error
      return data as ClientPeople
    },
  })
}

export interface ClientContactInput {
  id?: string | null
  clientId: string
  name: string
  title: string
  email: string
  country: string
  region: string
  city: string
  timeZone: string
  salesContactId?: string | null
}

export class ClientContactError extends Error {}

/** The database's own sentence for a refusal (GCC01-GCC04), never raw server text. */
function readable(error: { code?: string; message?: string }, fallback: string) {
  return new ClientContactError(error.code?.startsWith('GCC') && error.message ? error.message : fallback)
}

export async function saveClientContact(i: ClientContactInput): Promise<ClientContact> {
  const { data, error } = await db.rpc('client_contact_save', {
    _client: i.clientId,
    _id: i.id ?? null,
    _name: i.name,
    _title: i.title,
    _email: i.email,
    _country: i.country,
    _region: i.region,
    _city: i.city,
    _time_zone: i.timeZone,
    _sales_contact_id: i.salesContactId ?? null,
  })
  if (error) throw readable(error, 'Couldn\u2019t save the contact. Try again.')
  return (Array.isArray(data) ? data[0] : data) as ClientContact
}

export async function setClientContactArchived(id: string, archived: boolean) {
  const { error } = await db.rpc('client_contact_set_archived', { _id: id, _archived: archived })
  if (error) throw readable(error, archived ? 'Couldn\u2019t remove the contact. Try again.' : 'Couldn\u2019t bring the contact back. Try again.')
}

/** A place's time zone, or null when it isn't sure (a big country on its own). */
export async function zoneForPlace(p: { country: string; region: string; city: string }): Promise<string | null> {
  const code = countryCodeFor(p.country)
  if (!code) return null
  const { data, error } = await db.rpc('geo_time_zone', { _country: code, _region: p.region || null, _city: p.city || null })
  return error ? null : ((data as string | null) ?? null)
}

/** Names of the customer's interviewers per booking (guests aren't named on the profile). */
export async function customerInterviewersOf(bookingIds: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>()
  if (!bookingIds.length) return out
  const { data, error } = await db
    .from('scheduled_booking_contacts').select('booking_id, name').in('booking_id', bookingIds).eq('role', 'interviewer').order('name')
  if (error) return out
  for (const r of (data ?? []) as { booking_id: string; name: string }[]) out.set(r.booking_id, [...(out.get(r.booking_id) ?? []), r.name])
  return out
}

/* ---------- words and lists ---------- */

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

export const personOf = (p: ClientPerson) => (p.kind === 'saved' ? p.contact : p.person)

/** Saved contacts and Gio Sales' people as one list by name, without anyone already on it. */
export function clientPeopleList(people: ClientPeople | undefined, leaveOut: string[]): ClientPerson[] {
  const out = new Set(leaveOut.map((e) => e.toLowerCase()))
  const all: ClientPerson[] = [
    ...(people?.contacts ?? []).map((contact): ClientPerson => ({ kind: 'saved', contact })),
    ...(people?.sales ?? []).map((person): ClientPerson => ({ kind: 'sales', person })),
  ]
  return all
    .filter((p) => !out.has(personOf(p).email.toLowerCase()))
    .sort((a, b) => personOf(a).name.localeCompare(personOf(b).name))
}

/** Every word typed starts a word of the name, or sits in the title or email. */
export function matchesPerson(p: ClientPerson, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean)
  const { name, title, email } = personOf(p)
  const names = fold(name).split(/\s+/)
  return words.every((w) => names.some((n) => n.startsWith(w)) || fold(title ?? '').includes(w) || fold(email).includes(w))
}

export const contactPlace = (c: Pick<ClientContact, 'city' | 'region' | 'country'>) => c.city || c.region || c.country || ''

export const contactTime = (c: Pick<ClientContact, 'time_zone'>, now = new Date()) =>
  formatInTimeZone(now, c.time_zone, { hour: 'numeric', minute: '2-digit' })

/** "New York \u00b7 1:20 PM": where they are and what time it is there. */
export function contactClock(c: Pick<ClientContact, 'city' | 'region' | 'country' | 'time_zone'>, now = new Date()): string {
  const time = contactTime(c, now)
  const place = contactPlace(c)
  return place ? `${place} \u00b7 ${time}` : time
}

export const contactInitials = (name: string) => {
  const w = name.trim().split(/\s+/).filter(Boolean)
  return ((w[0]?.[0] ?? '?') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase()
}

/** What was typed in the picker, put in the right field of the new contact form. */
export const startFrom = (query: string): { name: string; email: string } => {
  const q = query.trim()
  return q.includes('@') ? { name: '', email: q.toLowerCase() } : { name: q, email: '' }
}
