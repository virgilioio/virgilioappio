// The people on a booking who aren't on the hiring team (2026-12-28): the customer's
// contacts, and which typed guests are outside the workspace. ASCII only.
import { CUSTOMERS_MAX, type BookingCustomer } from "./customerInvite.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The sheet names contacts by id; who they are comes from the database, and only
 * people of the job's own client count. Throws when one can't be found, so nobody is
 * left off an interview in silence.
 */
// deno-lint-ignore no-explicit-any
export async function customersFrom(db: any, raw: unknown, jobId: string | null | undefined): Promise<BookingCustomer[]> {
  const asked = new Map<string, "interviewer" | "guest">();
  for (const r of Array.isArray(raw) ? raw.slice(0, CUSTOMERS_MAX) : []) {
    if (typeof r?.contact_id === "string" && UUID.test(r.contact_id)) {
      asked.set(r.contact_id.toLowerCase(), r.role === "interviewer" ? "interviewer" : "guest");
    }
  }
  if (!asked.size) return [];
  const gone = "One of the customer's people is no longer saved. Remove them and add them again.";
  if (!jobId) throw new Error(gone);
  const { data: job } = await db.from("jobs").select("organization_id, organizations(name)").eq("id", jobId).maybeSingle();
  if (!job?.organization_id) throw new Error(gone);
  const { data, error } = await db
    .from("client_contacts")
    .select("id, name, email, time_zone")
    .eq("organization_id", job.organization_id)
    .in("id", [...asked.keys()]);
  if (error) throw new Error("Couldn't read the customer's people. Try again.");
  if ((data ?? []).length !== asked.size) throw new Error(gone);
  const company = (Array.isArray(job.organizations) ? job.organizations[0] : job.organizations)?.name ?? null;
  // deno-lint-ignore no-explicit-any
  return (data ?? []).map((c: any) => ({
    contact_id: c.id, email: String(c.email).toLowerCase(), name: c.name, company, time_zone: c.time_zone, role: asked.get(c.id)!,
  }));
}

/** Who from the customer was on a booking. */
// deno-lint-ignore no-explicit-any
export async function customersOn(db: any, bookingId: string): Promise<BookingCustomer[]> {
  const { data, error } = await db
    .from("scheduled_booking_contacts")
    .select("contact_id, email, name, company, time_zone, role")
    .eq("booking_id", bookingId);
  if (error) {
    console.error("[bookingPeople] contacts", error.message);
    return [];
  }
  return (data ?? []) as BookingCustomer[];
}

/** The guests who aren't active, internal members of the host's workspace. */
// deno-lint-ignore no-explicit-any
export async function outsiders(db: any, emails: string[], hostUserId: string): Promise<Set<string>> {
  const out = new Set(emails.map((e) => e.toLowerCase()));
  if (!out.size) return out;
  const { data: people } = await db.from("profiles").select("user_id, email").in("email", [...out]);
  // deno-lint-ignore no-explicit-any
  const ids = (people ?? []).map((p: any) => p.user_id).filter(Boolean);
  if (!ids.length) return out;
  const { data: seats } = await db
    .from("members").select("user_id, tenant_id, user_type").in("user_id", [...ids, hostUserId]).eq("user_status", "active");
  // deno-lint-ignore no-explicit-any
  const rows = (seats ?? []) as any[];
  const home = new Set(rows.filter((m) => m.user_id === hostUserId).map((m) => m.tenant_id));
  for (const p of people ?? []) {
    if (rows.some((m) => m.user_id === p.user_id && home.has(m.tenant_id) && m.user_type !== "external")) {
      out.delete(String(p.email).toLowerCase());
    }
  }
  return out;
}
