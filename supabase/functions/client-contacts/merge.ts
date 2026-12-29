// One list out of two: the client's people saved in Gio ATS and the ones Gio Sales
// has. Pure; tested from src/lib/__tests__/clientContacts.test.ts. ASCII only.

export interface SalesPerson {
  id: string;
  name: string;
  title: string | null;
  email: string;
}
export interface SavedPerson {
  id: string;
  email: string;
  sales_contact_id: string | null;
  archived_at: string | null;
}

const key = (email: string) => email.trim().toLowerCase();

/**
 * `sales` keeps only people Gio ATS doesn't have; someone removed from the list here
 * stays off it. `links` are saved people just recognised by their email.
 */
export function mergeSales<T extends SavedPerson>(saved: T[], people: SalesPerson[]) {
  const ids = new Set(saved.map((s) => s.sales_contact_id).filter(Boolean));
  const emails = new Set(saved.map((s) => key(s.email)));
  const usable = people.filter((p) => p?.id && p?.email && p.email.includes("@"));
  const links = saved
    .filter((s) => !s.archived_at && !s.sales_contact_id)
    .flatMap((s) => {
      const match = usable.find((p) => key(p.email) === key(s.email) && !ids.has(p.id));
      return match ? [{ id: s.id, sales_contact_id: match.id }] : [];
    });
  const linked = new Map(links.map((l) => [l.id, l.sales_contact_id]));
  return {
    contacts: saved
      .filter((s) => !s.archived_at)
      .map((s) => ({ ...s, sales_contact_id: s.sales_contact_id ?? linked.get(s.id) ?? null })),
    sales: usable
      .filter((p) => !ids.has(p.id) && !emails.has(key(p.email)))
      .map((p) => ({ id: p.id, name: p.name?.trim() || p.email, title: p.title?.trim() || null, email: key(p.email) })),
    links,
  };
}
