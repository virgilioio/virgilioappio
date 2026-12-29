import { UserPlus } from 'lucide-react'
import { RemovableChip } from '@/components/ui/removable-chip'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { CommandGroup, CommandItem } from '@/components/ui/command'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  contactClock,
  contactInitials,
  contactPlace,
  contactTime,
  matchesPerson,
  personOf,
  type ClientContact,
  type ClientPerson,
  type JobClient,
} from '@/lib/clientContacts'

/** The customer's side of the Interviewers and Guests fields (2026-12-28). */
export interface CustomerField {
  client: JobClient
  /** Everyone at the client who isn't on the interview yet. */
  options: ClientPerson[]
  /** The ones picked in this field. */
  chosen: ClientContact[]
  loading: boolean
  /** Gio Sales or the list itself couldn't be read. */
  note: string | null
  full: boolean
  onPick: (person: ClientPerson) => void
  onNew: (typed: string) => void
  onEdit: (contact: ClientContact) => void
  onRemove: (id: string) => void
}

export function CustomerChips({ field }: { field: CustomerField }) {
  return (
    <>
      {field.chosen.map((c) => (
        <Tooltip key={c.id}>
          <TooltipTrigger asChild>
            <span className="inline-flex max-w-full">
              <RemovableChip tone="green" size="md" className="max-w-full" onRemove={() => field.onRemove(c.id)}>
                <button
                  type="button"
                  onClick={() => field.onEdit(c)}
                  aria-label={`Edit ${c.name}`}
                  className="min-w-0 truncate leading-[18px]"
                >
                  {c.name}
                  <span className="ml-1.5 opacity-70">{field.client.name}</span>
                </button>
              </RemovableChip>
            </span>
          </TooltipTrigger>
          <TooltipContent side="top" className="text-xs">
            {c.email} · {contactClock(c)}
          </TooltipContent>
        </Tooltip>
      ))}
    </>
  )
}

export const customerMatches = (field: CustomerField | null, query: string) =>
  field && !field.full ? field.options.filter((p) => matchesPerson(p, query)) : []

/** "At Northwind": the client's people, each with where they are and their clock. */
export function CustomerOptions({ field, query }: { field: CustomerField; query: string }) {
  if (field.full) return null
  const rows = customerMatches(field, query)
  if (!rows.length && !field.loading && !field.note) return null
  return (
    <CommandGroup heading={`At ${field.client.name}`}>
      {rows.map((p) => {
        const { name, title, email } = personOf(p)
        return (
          <CommandItem key={email} value={`client-${email}`} onSelect={() => field.onPick(p)} className="items-start">
            <Avatar className="h-5 w-5">
              <AvatarFallback className="bg-pastel-green text-[9px] text-pastel-green-foreground">{contactInitials(name)}</AvatarFallback>
            </Avatar>
            <span className="min-w-0 flex-1">
              <span className="block truncate">{name}</span>
              <span className="block truncate text-[12px] leading-4 text-virgilio-muted">{title ? `${title} · ${email}` : email}</span>
            </span>
            {/* A long city is cut; the time never is. */}
            <div className="ml-auto flex shrink-0 items-baseline justify-end gap-1 text-[12px] leading-5 tabular-nums text-virgilio-muted">
              {p.kind === 'saved' ? (
                <>
                  {contactPlace(p.contact) && <span className="max-w-[84px] truncate">{contactPlace(p.contact)}</span>}
                  <span className="shrink-0">{contactTime(p.contact)}</span>
                </>
              ) : (
                <span style={{ color: '#B45309' }}>Add time zone</span>
              )}
            </div>
          </CommandItem>
        )
      })}
      {(field.note || (field.loading && !rows.length)) && (
        <p className="mb-0 px-2 py-1 text-[12px] leading-4 text-virgilio-muted">
          {field.loading ? `Loading ${field.client.name}\u2019s people\u2026` : field.note}
        </p>
      )}
    </CommandGroup>
  )
}

/** Always the last row: someone at the client who isn't saved anywhere yet. */
export function NewCustomerOption({ field, query }: { field: CustomerField; query: string }) {
  if (field.full) return null
  const q = query.trim()
  return (
    <CommandGroup>
      <CommandItem value="client-new" onSelect={() => field.onNew(q)}>
        <UserPlus className="text-virgilio-purple" />
        <span className="min-w-0 flex-1 truncate">
          New {field.client.name} contact{q ? <span className="text-virgilio-muted"> &ldquo;{q}&rdquo;</span> : null}
        </span>
      </CommandItem>
    </CommandGroup>
  )
}
