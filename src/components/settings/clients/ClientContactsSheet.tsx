import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { MoreHorizontal, Pencil, Plus, UserMinus } from 'lucide-react'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { Loadable } from '@/components/ui/loadable'
import { AnimatedEmpty } from '@/components/empty/AnimatedEmpty'
import { LoadError } from '@/components/empty/LoadError'
import { ClientContactDialog, type ClientContactStart } from '@/components/candidates/ClientContactDialog'
import { useLoadTimeout } from '@/hooks/useLoadTimeout'
import { toast } from '@/hooks/use-toast'
import { collapseRows, rowsById } from '@/lib/motion'
import { undoToast } from '@/lib/undoToast'
import {
  ClientContactError,
  clientPeopleKey,
  clientPeopleList,
  contactClock,
  contactInitials,
  personOf,
  setClientContactArchived,
  useClientPeople,
  type ClientContact,
  type ClientPeople,
  type JobClient,
} from '@/lib/clientContacts'

/**
 * Settings > Clients > a client's people (2026-12-28): who can be put on interviews
 * for them. Gio Sales' contacts are here too, waiting for a time zone.
 */
export function ClientContactsSheet({ client, onClose }: { client: JobClient | null; onClose: () => void }) {
  const last = useRef<JobClient | null>(client)
  if (client) last.current = client
  const shown = last.current
  const queryClient = useQueryClient()
  const people = useClientPeople(client?.id, !!client)
  const timedOut = useLoadTimeout(!!client && people.isPending)
  const [form, setForm] = useState<ClientContactStart | null>(null)
  const list = useRef<HTMLUListElement>(null)
  const rows = clientPeopleList(people.data, [])

  const refresh = () => {
    if (shown) void queryClient.invalidateQueries({ queryKey: clientPeopleKey(shown.id) })
  }
  const failed = (e: unknown, words: string) =>
    toast({ variant: 'destructive', title: e instanceof ClientContactError ? e.message : words })

  const remove = async (c: ClientContact) => {
    if (!shown) return
    try {
      await setClientContactArchived(c.id, true)
    } catch (e) {
      failed(e, 'Couldn\u2019t remove the contact. Try again.')
      return
    }
    await collapseRows(rowsById([c.id], list.current ?? undefined)).done
    queryClient.setQueryData<ClientPeople>(clientPeopleKey(shown.id), (d) =>
      d ? { ...d, contacts: d.contacts.filter((x) => x.id !== c.id) } : d)
    refresh()
    undoToast(`${c.name} removed from ${shown.name}\u2019s contacts`, async () => {
      try {
        await setClientContactArchived(c.id, false)
        refresh()
      } catch (e) {
        failed(e, 'Couldn\u2019t bring the contact back. Try again.')
      }
    })
  }

  return (
    <Sheet open={!!client} onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-[560px]">
        <header className="shrink-0 border-b border-virgilio-border px-6 pb-4 pt-6">
          <div className="font-inter text-[10.5px] font-semibold uppercase tracking-[0.08em] text-virgilio-purple">Client contacts</div>
          <SheetTitle className="mt-1.5 line-clamp-2 pr-8 text-h2 text-virgilio-text">{shown?.name}</SheetTitle>
          <SheetDescription className="mt-1 text-[13px] leading-5 text-virgilio-muted">
            People you can put on interviews as interviewers or guests. They don&rsquo;t get access to Gio.
          </SheetDescription>
          <Button size="sm" icon={Plus} className="mt-3" onClick={() => setForm({})}>
            New contact
          </Button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {people.isError || timedOut ? (
            <div className="py-10">
              <LoadError what={`${shown?.name ?? 'the client'}\u2019s contacts`} timedOut={timedOut && !people.isError} onRetry={() => void people.refetch()} compact />
            </div>
          ) : (
            <Loadable
              loading={people.isPending}
              skeleton={<div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[56px] w-full rounded-[12px]" />)}</div>}
            >
              {people.data && !people.data.sales_reached && (
                <p className="mb-3 text-[12.5px] text-virgilio-muted">Couldn&rsquo;t reach Gio Sales, so only the contacts saved here show.</p>
              )}
              {rows.length === 0 && !people.isPending ? (
                <div className="py-8">
                  <AnimatedEmpty
                    scene="candidates"
                    size="compact"
                    onceKey="client-contacts"
                    title={`Nobody saved at ${shown?.name} yet`}
                    body="Add the people who interview or sit in, with their time zone, and they're ready when you schedule."
                  />
                </div>
              ) : (
                <ul ref={list} className="overflow-hidden rounded-[14px] border border-virgilio-border bg-white">
                  {rows.map((p) => {
                    const { name, title, email } = personOf(p)
                    const start: ClientContactStart = p.kind === 'saved'
                      ? { contact: p.contact }
                      : { name, title, email, salesContactId: p.person.id }
                    return (
                      <li
                        key={email}
                        data-row-id={p.kind === 'saved' ? p.contact.id : undefined}
                        className="flex min-h-[56px] items-center gap-3 border-b border-[#F1F0EC] px-4 py-2 last:border-b-0"
                      >
                        <Avatar className="h-8 w-8 shrink-0">
                          <AvatarFallback className="bg-pastel-green text-[11px] text-pastel-green-foreground">{contactInitials(name)}</AvatarFallback>
                        </Avatar>
                        <button type="button" onClick={() => setForm(start)} className="min-w-0 flex-1 text-left">
                          <span className="block truncate text-[13px] font-medium text-virgilio-text hover:underline">{name}</span>
                          <span className="block truncate text-[12px] text-virgilio-muted">{title ? `${title} · ${email}` : email}</span>
                        </button>
                        {p.kind === 'saved' ? (
                          <>
                            <span className="hidden max-w-[150px] shrink-0 truncate text-[12px] tabular-nums text-virgilio-muted sm:block">
                              {contactClock(p.contact)}
                            </span>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={`Actions for ${name}`}>
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onSelect={() => setForm(start)}>
                                  <Pencil />
                                  <span className="truncate">Edit</span>
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem className="text-destructive" onSelect={() => void remove(p.contact)}>
                                  <UserMinus />
                                  <span className="truncate">Remove</span>
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </>
                        ) : (
                          <Button variant="secondary" size="sm" className="shrink-0" onClick={() => setForm(start)}>
                            Add time zone
                          </Button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </Loadable>
          )}
        </div>

        {shown && (
          <ClientContactDialog
            client={shown}
            start={form}
            onClose={() => setForm(null)}
            onSaved={(c) => {
              toast({ title: `${c.name} saved` })
              setForm(null)
              refresh()
            }}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}
