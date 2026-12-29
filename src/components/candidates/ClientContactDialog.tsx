import { useEffect, useRef, useState } from 'react'
import { UserPlus, UserRoundPen } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PlaceFieldsByName } from '@/components/ui/place-picker'
import { UnsavedGuard } from '@/components/ui/unsaved-guard'
import { TimezonePicker } from '@/components/booking/TimezonePicker'
import { shakeFirstInvalid } from '@/lib/motion'
import { detectTimeZone } from '@/lib/timezoneFormat'
import { ClientContactError, saveClientContact, zoneForPlace, type ClientContact, type JobClient } from '@/lib/clientContacts'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface Draft {
  name: string
  title: string
  email: string
  country: string
  region: string
  city: string
  timeZone: string
}

export interface ClientContactStart {
  /** Editing this one; without it, a new contact. */
  contact?: ClientContact | null
  /** Filled in for a new contact: what was typed, or who Gio Sales has. */
  name?: string
  title?: string | null
  email?: string
  salesContactId?: string | null
}

const draftFrom = (s: ClientContactStart | null): Draft => ({
  name: s?.contact?.name ?? s?.name ?? '',
  title: s?.contact?.title ?? s?.title ?? '',
  email: s?.contact?.email ?? s?.email ?? '',
  country: s?.contact?.country ?? '',
  region: s?.contact?.region ?? '',
  city: s?.contact?.city ?? '',
  timeZone: s?.contact?.time_zone ?? '',
})

/**
 * A customer's contact (2026-12-28): who they are and where, so interviews respect
 * their day. Opens while scheduling and from Settings > Clients. The time zone follows
 * the city until someone picks one by hand.
 */
export function ClientContactDialog({
  client,
  start,
  onClose,
  onSaved,
  saveLabel = 'Save',
}: {
  client: JobClient
  /** What it opens with; null while closed. */
  start: ClientContactStart | null
  onClose: () => void
  onSaved: (contact: ClientContact) => void
  saveLabel?: string
}) {
  const open = !!start
  const [draft, setDraft] = useState<Draft>(() => draftFrom(start))
  const [opened, setOpened] = useState<Draft>(() => draftFrom(start))
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [guard, setGuard] = useState(false)
  const handPicked = useRef(false)
  const lookup = useRef(0)
  const formRef = useRef<HTMLFormElement>(null)
  // The words stay put while the dialog closes.
  const last = useRef<ClientContactStart | null>(start)
  if (start) last.current = start
  const editing = !!last.current?.contact
  const known = !!last.current?.salesContactId

  useEffect(() => {
    if (!start) return
    const d = draftFrom(start)
    setDraft(d)
    setOpened(d)
    setTried(false)
    setSaving(false)
    setError(null)
    setGuard(false)
    handPicked.current = false
    lookup.current += 1
  }, [start])

  const patch = (p: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...p }))
    setError(null)
  }

  const setPlace = (place: { country: string; region: string; city: string }) => {
    patch(place)
    if (handPicked.current) return
    const n = ++lookup.current
    void zoneForPlace(place).then((zone) => {
      if (n !== lookup.current || handPicked.current) return
      if (zone) setDraft((d) => ({ ...d, timeZone: zone }))
    })
  }

  const errors = {
    name: draft.name.trim() ? undefined : 'Add their name.',
    email: !draft.email.trim() ? 'Add their email.' : EMAIL.test(draft.email.trim()) ? undefined : 'That email address isn\u2019t valid.',
    timeZone: draft.timeZone ? undefined : 'Choose their time zone.',
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(opened)
  const close = () => {
    if (saving) return
    if (dirty) setGuard(true)
    else onClose()
  }

  const save = async () => {
    if (saving) return
    setTried(true)
    if (errors.name || errors.email || errors.timeZone) {
      requestAnimationFrame(() => shakeFirstInvalid(formRef.current ?? undefined))
      return
    }
    setSaving(true)
    setError(null)
    try {
      const saved = await saveClientContact({
        id: start?.contact?.id,
        clientId: client.id,
        name: draft.name.trim(),
        title: draft.title.trim(),
        email: draft.email.trim(),
        country: draft.country,
        region: draft.region,
        city: draft.city,
        timeZone: draft.timeZone,
        salesContactId: start?.salesContactId,
      })
      onSaved(saved)
    } catch (e) {
      setError(e instanceof ClientContactError ? e.message : 'Couldn\u2019t save the contact. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close() }}>
      <DialogContent
        className="flex max-h-[calc(100dvh-48px)] w-[480px] max-w-[calc(100vw-32px)] flex-col gap-0 overflow-hidden rounded-[18px] border-0 p-0 sm:rounded-[18px]"
        style={{ boxShadow: '0 28px 90px -14px rgba(13,13,9,0.42), 0 0 0 1px rgba(13,13,9,0.04)' }}
        closeClassName="right-5 top-5"
      >
        <header className="flex shrink-0 items-start gap-[14px]" style={{ padding: '22px 24px 18px', borderBottom: '1px solid #F1F0EC' }}>
          <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-pastel-green text-pastel-green-foreground">
            {editing ? <UserRoundPen className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
          </span>
          <div className="min-w-0 flex-1 pr-6">
            <DialogTitle className="mt-0.5 line-clamp-2 break-words font-poppins text-[17px] font-semibold leading-snug text-text-primary [text-wrap:pretty]">
              {editing || known ? last.current?.contact?.name ?? last.current?.name : `New contact at ${client.name}`}
            </DialogTitle>
            <DialogDescription className="mt-1 font-inter text-[13px] leading-[1.5] text-text-secondary [text-wrap:pretty]">
              {known
                ? `Already a contact in Gio Sales. Add where they are once, and it\u2019s kept for every job with ${client.name}.`
                : editing
                  ? `At ${client.name}. Changes apply to the next invites, not to ones already sent.`
                  : 'Saved for every job with this client. They don\u2019t get access to Gio.'}
            </DialogDescription>
          </div>
        </header>

        <form
          ref={formRef}
          noValidate
          onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); void save() }}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="min-h-0 flex-1 overflow-y-auto" style={{ padding: '18px 24px 8px' }}>
            <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
              <FormField label="Name" required htmlFor="client-contact-name" error={tried ? errors.name : undefined}>
                <Input value={draft.name} maxLength={120} autoComplete="off" onChange={(e) => patch({ name: e.target.value })} />
              </FormField>
              <FormField label="Title" htmlFor="client-contact-title" error={undefined}>
                <Input value={draft.title} maxLength={120} autoComplete="off" placeholder="Optional" onChange={(e) => patch({ title: e.target.value })} />
              </FormField>
            </div>
            <FormField label="Email" required htmlFor="client-contact-email" error={tried ? errors.email : undefined}>
              <Input type="email" value={draft.email} maxLength={255} autoComplete="off" onChange={(e) => patch({ email: e.target.value })} />
            </FormField>
            <div className="space-y-2">
              <Label>Where they are</Label>
              <PlaceFieldsByName
                idPrefix="client-contact"
                fields={['country', 'city']}
                value={{ country: draft.country, region: draft.region, city: draft.city }}
                onChange={setPlace}
              />
            </div>
            <div className="mt-4 space-y-2">
              <Label>
                Time zone <span className="text-destructive">*</span>
              </Label>
              <TimezonePicker
                value={draft.timeZone}
                onChange={(z) => { handPicked.current = true; patch({ timeZone: z }) }}
                detected={detectTimeZone()}
                invalid={tried && !!errors.timeZone}
                className="h-[var(--input-height)] rounded-brand text-sm"
              />
              <p className="mb-0 min-h-[18px] font-inter text-[12px] leading-[18px] text-text-secondary">
                {tried && errors.timeZone ? (
                  <span className="font-medium text-virgilio-error">{errors.timeZone}</span>
                ) : (
                  'Set from the city. Change it if they work on other hours.'
                )}
              </p>
            </div>
            <p role="alert" className="mb-0 min-h-[18px] pt-1 font-inter text-[12.5px] text-[#B91C1C]">{error}</p>
          </div>

          <footer className="relative flex shrink-0 items-center justify-end gap-3" style={{ padding: '13px 24px', borderTop: '1px solid #F1F0EC', background: '#FAFAF7' }}>
            <Button type="button" variant="secondary" disabled={saving} onClick={close}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {saveLabel}
            </Button>
            <UnsavedGuard open={guard} onKeep={() => setGuard(false)} onDiscard={onClose} />
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  )
}
