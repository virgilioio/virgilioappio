import { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabaseClient';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { RemovableChip } from '@/components/ui/removable-chip';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { toast } from '@/hooks/use-toast';
import {
  AlertCircle,
  CheckCircle2,
  Layers,
  Mail,
  MapPin,
  Phone,
  Save,
  Send,
  UserPlus,
  Users,
  Video,
  CalendarX,
} from 'lucide-react';
import { startOfMonth, endOfMonth, parseISO, addDays } from 'date-fns';
import { useBookingAvailability } from '@/hooks/useBookingAvailability';
import { DayTimeGrid, type GridPanelist } from './DayTimeGrid';
import { InvitationCard } from './InvitationCard';
import { ClientContactDialog, type ClientContactStart } from './ClientContactDialog';
import { CustomerChips, CustomerOptions, NewCustomerOption, customerMatches, type CustomerField } from './CustomerPicker';
import {
  clientPeopleKey,
  clientPeopleList,
  contactInitials,
  personOf,
  startFrom,
  useClientPeople,
  useJobClient,
  type ClientContact,
  type ClientPerson,
  type CustomerRole,
  type InterviewCustomer,
} from '@/lib/clientContacts';
import { NEW_INVITATION, fileToBase64, withoutClash, type CandidateInvite, type InvitationDraft } from '@/lib/interviewInvite';
import { useUserProfile } from '@/hooks/useUserProfile';
import {
  clampStart,
  findOverlaps,
  holdsFor,
  offHoursOnDay,
  minuteLabel,
  panelFreeWindows,
  rangeOnDay,
  shiftDayKey,
  zoneMinuteOfDay,
  zoneWallToUtc,
  type BusyInterval,
} from '@/lib/scheduleGrid';
import {
  dayKeyToLocalDate,
  detectTimeZone,
  formatInTimeZone,
  isValidTimeZone,
  zoneAbbr,
  localDayKey,
  zoneDayKey,
} from '@/lib/timezoneFormat';
import { useCustomerMembers, type Member } from '@/hooks/useCustomerMembers';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import { DatePickerVirgilio } from '@/components/ui/date-picker-virgilio';
import { TimezonePicker } from '@/components/booking/TimezonePicker';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { useAuth } from '@/contexts/AuthContext';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@/lib/zodResolver';
import * as z from 'zod';
import { Form } from '@/components/ui/form';
import { cn } from '@/lib/utils';
import { GoogleMeetLogo } from '@/components/icons/GoogleMeetLogo';
import { confirmDestructive } from '@/components/ui/confirm-dialog';
import { useCandidateAddress } from '@/lib/candidateEmail';
import { CandidateEmailCard } from './CandidateEmailCard';

const formSchema = z.object({
  candidate_name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  // '' when Gio has no email for them: only the interviewers are invited (2026-12-29).
  candidate_email: z.string().max(255),
  candidate_phone: z.string().max(20).optional(),
  notes: z.string().max(500, 'Notes must be less than 500 characters').optional(),
});

type FormData = z.infer<typeof formSchema>;

interface ScheduleInterviewSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  candidateId: string;
  candidateName: string;
  candidateEmail: string;
  candidatePhone?: string;
  jobId: string;
  jobTitle: string;
  organizationId: string;
  jhsId: string;
  stageName: string;
  associationId: string;
  oldBookingId?: string | null;
  onDeleted?: () => void;
  /** Add interview (2026-12-28): one more interview at this stage, with this person
   *  only, even on a stage whose panel normally interviews together. */
  withUserId?: string | null;
  /** The candidate's profile changed here (an email was added): reload it behind the sheet. */
  onCandidateChanged?: () => void;
}

type LocationKind = 'video' | 'phone' | 'onsite';
const LOCATION_KINDS: LocationKind[] = ['video', 'phone', 'onsite'];
const LOCATIONS: Record<LocationKind, { label: string; hint: string }> = {
  video: { label: 'Video call', hint: 'Google Meet' },
  phone: { label: 'Phone', hint: "We'll dial out" },
  onsite: { label: 'On-site', hint: 'Address optional' },
};
/** A video call is Google Meet, so it carries Google's own icon. */
const locationIcon = (kind: LocationKind, size: number) => {
  if (kind === 'video') return <GoogleMeetLogo size={size} alt="" />;
  const Icon = kind === 'phone' ? Phone : MapPin;
  return <Icon size={size} strokeWidth={1.6} className="shrink-0 text-virgilio-muted" aria-hidden />;
};

const DURATIONS = [15, 30, 45, 60, 90];
/** The usual lengths, plus the one set by dragging the block's edge. */
const durationOptions = (current: number) =>
  DURATIONS.includes(current) ? DURATIONS : [...DURATIONS, current].sort((a, b) => a - b);

interface StageInterviewer {
  id: string;
  member_id: string;
  assignment_type: 'required' | 'optional' | 'backup' | 'manual';
  member_user_id?: string;
  profiles: {
    first_name: string | null;
    last_name: string | null;
    avatar_url: string | null;
    timezone?: string | null;
  } | null;
  booking_configurations: {
    id: string;
    display_name: string;
    description: string | null;
    duration_minutes: number;
    is_active: boolean;
  } | null;
}

function SectionCard({
  label,
  rightSlot,
  children,
}: {
  label: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between px-1">
        <span className="text-form-label text-virgilio-muted">{label}</span>
        {rightSlot ? <div className="flex items-center gap-2">{rightSlot}</div> : null}
      </div>
      <div className="bg-white border border-virgilio-border rounded-2xl p-5 space-y-4">
        {children}
      </div>
    </section>
  );
}

function fullName(p: StageInterviewer): string {
  return `${p.profiles?.first_name || ''} ${p.profiles?.last_name || ''}`.trim() || 'Unknown';
}

function initials(p: StageInterviewer): string {
  const f = p.profiles?.first_name?.[0] || 'I';
  const l = p.profiles?.last_name?.[0] || '';
  return `${f}${l}`;
}

/** Picking someone keeps the list open for the next one, as with teammates; only the
 *  contact form closes it. */
const closing = (f: CustomerField, close: () => void, next: () => void): CustomerField => ({
  ...f,
  onPick: (p) => { (p.kind === 'saved' ? next : close)(); f.onPick(p); },
  onNew: (q) => { close(); f.onNew(q); },
});

function PanelistComboField({
  selected,
  available,
  unavailable,
  onSelect,
  onRemove,
  disabled,
  customers = null,
  fixed = false,
}: {
  selected: StageInterviewer[];
  available: StageInterviewer[];
  unavailable: { name: string }[];
  onSelect: (p: StageInterviewer) => void;
  onRemove: (id: string) => void;
  disabled?: boolean;
  /** The customer's people, on a customer's job. */
  customers?: CustomerField | null;
  /** The whole panel interviews together, so only customers can be added. */
  fixed?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);

  const selectedIds = new Set(selected.map((s) => s.id));
  const q = query.toLowerCase();
  const filteredAvailable = available.filter(
    (a) => !selectedIds.has(a.id) && fullName(a).toLowerCase().includes(q),
  );
  const filteredUnavailable = unavailable.filter((u) => u.name.toLowerCase().includes(q));

  const [editing, setEditing] = useState(false);

  const activate = () => {
    if (disabled) return;
    setEditing(true);
    setOpen(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const deactivate = () => {
    setEditing(false);
    setOpen(false);
    setQuery('');
  };

  const nextOne = () => {
    setQuery('');
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  return (
    <Popover open={open && editing && !disabled} onOpenChange={(o) => { if (!o) deactivate(); }}>
      <div role="group" className="flex flex-wrap items-center gap-1.5">
        {selected.map((p) =>
          fixed ? (
            <Badge key={p.id} tone="purple" size="md">
              {fullName(p)}
            </Badge>
          ) : (
            <RemovableChip key={p.id} tone="purple" size="md" onRemove={() => onRemove(p.id)}>
              {fullName(p)}
            </RemovableChip>
          ),
        )}
        {customers && <CustomerChips field={customers} />}
        <PopoverAnchor asChild>
          <div ref={anchorRef} className="inline-flex">
            {editing ? (
              <div
                className={cn(
                  'inline-flex items-center h-7 px-3 rounded-full bg-white',
                  'border border-dashed border-virgilio-purple/50',
                  'focus-within:ring-2 focus-within:ring-virgilio-purple/30',
                )}
              >
                <input
                  ref={inputRef}
                  value={query}
                  disabled={disabled}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace' && !query && customers?.chosen.length) {
                      customers.onRemove(customers.chosen[customers.chosen.length - 1].id);
                    } else if (e.key === 'Backspace' && !query && selected.length > 0 && !fixed) {
                      onRemove(selected[selected.length - 1].id);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      deactivate();
                    }
                  }}
                  placeholder="Type a name…"
                  className="bg-transparent border-0 outline-none text-[12px] font-poppins font-medium text-virgilio-ink placeholder:text-virgilio-ink/50"
                  style={{ width: `${Math.max(140, query.length * 8 + 40)}px` }}
                />
              </div>
            ) : (
              <button
                type="button"
                disabled={disabled}
                onPointerDown={(e) => {
                  e.preventDefault();
                  activate();
                }}
                className={cn(
                  'inline-flex items-center h-7 px-3 rounded-full',
                  'border border-dashed border-virgilio-border bg-transparent',
                  'text-[12px] font-poppins font-medium text-virgilio-ink/70',
                  'transition-colors',
                  'hover:border-virgilio-purple/50 hover:bg-[hsl(var(--badge-lilac))]/40 hover:text-virgilio-ink',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-virgilio-purple/30',
                  disabled && 'opacity-50 cursor-not-allowed',
                )}
              >
                + Add interviewer
              </button>
            )}
          </div>
        </PopoverAnchor>
      </div>
      <PopoverContent
        className={cn('w-[--radix-popover-trigger-width] max-w-[calc(100vw-32px)] p-[var(--menu-pad)]', customers ? 'min-w-[min(380px,calc(100vw-32px))]' : 'min-w-[280px]')}
        align="start"
        sideOffset={6}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onFocusOutside={(e) => {
          const t = e.target as Node | null;
          if (t && anchorRef.current?.contains(t)) e.preventDefault();
        }}
        onInteractOutside={(e) => {
          const t = e.target as Node | null;
          if (t && anchorRef.current?.contains(t)) e.preventDefault();
        }}
      >
        <Command shouldFilter={false}>
          <CommandList className="max-h-[280px]">
            {!customers && filteredAvailable.length === 0 && filteredUnavailable.length === 0 && (
              <CommandEmpty>No teammates match.</CommandEmpty>
            )}
            {customers && <CustomerOptions field={closing(customers, deactivate, nextOne)} query={query} />}
            {filteredAvailable.length > 0 && (
              <CommandGroup heading={customers ? 'Your team' : undefined}>
                {filteredAvailable.map((p) => (
                  <CommandItem
                    key={p.id}
                    value={p.id}
                    onSelect={() => {
                      onSelect(p);
                      setQuery('');
                      requestAnimationFrame(() => inputRef.current?.focus());
                    }}
                  >
                    <Avatar className="h-5 w-5">
                      <AvatarImage src={p.profiles?.avatar_url || undefined} />
                      <AvatarFallback className="text-[9px]">{initials(p)}</AvatarFallback>
                    </Avatar>
                    <span className="flex-1 truncate">{fullName(p)}</span>
                    <span className="text-[10.5px] text-virgilio-muted capitalize">
                      {p.assignment_type}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {filteredUnavailable.length > 0 && (
              <CommandGroup heading="No calendar connected">
                {filteredUnavailable.map((u) => (
                  <CommandItem key={u.name} value={u.name} disabled>
                    <span className="flex-1 truncate text-virgilio-muted">{u.name}</span>
                    <span className="text-[10.5px] text-virgilio-muted">No calendar</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {customers && <NewCustomerOption field={closing(customers, deactivate, nextOne)} query={query} />}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}


const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function GuestComboField({
  emails,
  onChange,
  members,
  excludeEmails,
  max = 10,
  customers = null,
}: {
  emails: string[];
  onChange: (emails: string[]) => void;
  members: Member[] | undefined;
  excludeEmails: string[];
  max?: number;
  customers?: CustomerField | null;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);

  const memberByEmail = useMemo(() => {
    const map = new Map<string, Member>();
    members?.forEach((m) => {
      const e = m.profile?.email?.toLowerCase();
      if (e) map.set(e, m);
    });
    return map;
  }, [members]);

  const excludedSet = useMemo(() => {
    const s = new Set<string>();
    emails.forEach((e) => s.add(e.toLowerCase()));
    excludeEmails.forEach((e) => e && s.add(e.toLowerCase()));
    return s;
  }, [emails, excludeEmails]);

  const q = query.trim().toLowerCase();
  const filteredMembers = useMemo(() => {
    if (!members) return [];
    return members
      .filter((m) => {
        const email = m.profile?.email?.toLowerCase() || '';
        if (!email || excludedSet.has(email)) return false;
        if (!q) return true;
        const first = m.profile?.first_name?.toLowerCase() || '';
        const last = m.profile?.last_name?.toLowerCase() || '';
        return (
          email.includes(q) ||
          first.includes(q) ||
          last.includes(q) ||
          `${first} ${last}`.includes(q)
        );
      })
      .slice(0, 8);
  }, [members, q, excludedSet]);

  const isValidEmail = q.length > 0 && EMAIL_REGEX.test(q);
  const queryMatchesMember = !!q && filteredMembers.some(
    (m) => (m.profile?.email || '').toLowerCase() === q,
  );
  const customerRows = customerMatches(customers, query);
  const queryMatchesCustomer = !!q && customerRows.some((p) => personOf(p).email.toLowerCase() === q);
  const showExternalOption = isValidEmail && !queryMatchesMember && !queryMatchesCustomer && !excludedSet.has(q);
  const atCap = emails.length + (customers?.chosen.length ?? 0) >= max;

  const addEmail = (raw: string) => {
    const email = raw.trim().toLowerCase();
    if (!email || !EMAIL_REGEX.test(email)) return;
    if (excludedSet.has(email)) return;
    if (atCap) return;
    onChange([...emails, email]);
    setQuery('');
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const removeEmail = (email: string) => {
    onChange(emails.filter((e) => e !== email));
  };

  const activate = () => {
    if (atCap) return;
    setEditing(true);
    setOpen(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const deactivate = () => {
    setEditing(false);
    setOpen(false);
    setQuery('');
  };

  const nextOne = () => {
    setQuery('');
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const guestLabel = (email: string) => {
    const m = memberByEmail.get(email.toLowerCase());
    if (!m?.profile) return null;
    const name = [m.profile.first_name, m.profile.last_name].filter(Boolean).join(' ');
    return name || null;
  };

  return (
    <TooltipProvider>
      <Popover open={open && editing && !atCap} onOpenChange={(o) => { if (!o) deactivate(); }}>
        <div role="group" className="flex flex-wrap items-center gap-1.5">
          {customers && <CustomerChips field={customers} />}
          {emails.map((email) => {
            const name = guestLabel(email);
            const isTeammate = !!name;
            return (
              <Tooltip key={email}>
                <TooltipTrigger asChild>
                  <span className="inline-flex">
                    <RemovableChip
                      tone={isTeammate ? 'purple' : 'neutral'}
                      size="md"
                      onRemove={() => removeEmail(email)}
                      icon={isTeammate ? undefined : Mail}
                    >
                      {name || email}
                    </RemovableChip>
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-xs">
                  {isTeammate ? email : 'External guest'}
                </TooltipContent>
              </Tooltip>
            );
          })}
          <PopoverAnchor asChild>
            <div ref={anchorRef} className="inline-flex">
              {editing && !atCap ? (
                <div
                  className={cn(
                    'inline-flex items-center h-7 px-3 rounded-full bg-white',
                    'border border-dashed border-virgilio-purple/50',
                    'focus-within:ring-2 focus-within:ring-virgilio-purple/30',
                  )}
                >
                  <input
                    ref={inputRef}
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace' && !query && emails.length > 0) {
                        removeEmail(emails[emails.length - 1]);
                      } else if (e.key === 'Enter') {
                        e.preventDefault();
                        if (customers && customerRows.length > 0 && q && !showExternalOption) {
                          closing(customers, deactivate, nextOne).onPick(customerRows[0]);
                        } else if (filteredMembers.length > 0 && !showExternalOption) {
                          const email = filteredMembers[0].profile?.email;
                          if (email) addEmail(email);
                        } else if (showExternalOption) {
                          addEmail(q);
                        }
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        deactivate();
                      }
                    }}
                    placeholder="Name or email…"
                    className="bg-transparent border-0 outline-none text-[12px] font-poppins font-medium text-virgilio-ink placeholder:text-virgilio-ink/50"
                    style={{ width: `${Math.max(160, query.length * 8 + 40)}px` }}
                  />
                </div>
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      disabled={atCap}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        activate();
                      }}
                      className={cn(
                        'inline-flex items-center h-7 px-3 rounded-full',
                        'border border-dashed border-virgilio-border bg-transparent',
                        'text-[12px] font-poppins font-medium text-virgilio-ink/70',
                        'transition-colors',
                        'hover:border-virgilio-purple/50 hover:bg-[hsl(var(--badge-lilac))]/40 hover:text-virgilio-ink',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-virgilio-purple/30',
                        atCap && 'opacity-50 cursor-not-allowed',
                      )}
                    >
                      + Add guest
                    </button>
                  </TooltipTrigger>
                  {atCap && (
                    <TooltipContent side="top" className="text-xs">
                      Maximum {max} guests
                    </TooltipContent>
                  )}
                </Tooltip>
              )}
            </div>
          </PopoverAnchor>
        </div>
        <PopoverContent
          className={cn('w-[--radix-popover-trigger-width] max-w-[calc(100vw-32px)] p-[var(--menu-pad)]', customers ? 'min-w-[min(380px,calc(100vw-32px))]' : 'min-w-[300px]')}
          align="start"
          sideOffset={6}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onFocusOutside={(e) => {
            const t = e.target as Node | null;
            if (t && anchorRef.current?.contains(t)) e.preventDefault();
          }}
          onInteractOutside={(e) => {
            const t = e.target as Node | null;
            if (t && anchorRef.current?.contains(t)) e.preventDefault();
          }}
        >
          <Command shouldFilter={false}>
            <CommandList className="max-h-[280px]">
              {!customers && filteredMembers.length === 0 && !showExternalOption && (
                <CommandEmpty>
                  {q
                    ? isValidEmail
                      ? 'Already added.'
                      : 'Type a name or valid email.'
                    : 'Start typing to search teammates…'}
                </CommandEmpty>
              )}
              {customers && <CustomerOptions field={closing(customers, deactivate, nextOne)} query={query} />}
              {filteredMembers.length > 0 && (
                <CommandGroup heading={customers ? 'Your team' : 'Teammates'}>
                  {filteredMembers.map((m) => {
                    const email = m.profile?.email || '';
                    const first = m.profile?.first_name || '';
                    const last = m.profile?.last_name || '';
                    const name = [first, last].filter(Boolean).join(' ') || email;
                    const init = `${first[0] || '?'}${last[0] || ''}`.toUpperCase();
                    return (
                      <CommandItem
                        key={m.id}
                        value={email}
                        onSelect={() => addEmail(email)}
                      >
                        <Avatar className="h-5 w-5">
                          <AvatarImage src={m.profile?.avatar_url || undefined} />
                          <AvatarFallback className="text-[9px]">{init}</AvatarFallback>
                        </Avatar>
                        <span className="flex-1 truncate">{name}</span>
                        <span className="text-[10.5px] text-virgilio-muted truncate">{email}</span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              )}
              {showExternalOption && (
                <CommandGroup heading="External">
                  <CommandItem value={`__ext_${q}`} onSelect={() => addEmail(q)}>
                    <UserPlus className="h-3.5 w-3.5 text-virgilio-purple" />
                    <span className="flex-1 truncate">
                      Add <span className="font-medium">{q}</span> as external guest
                    </span>
                  </CommandItem>
                </CommandGroup>
              )}
              {customers && <NewCustomerOption field={closing(customers, deactivate, nextOne)} query={query} />}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </TooltipProvider>
  );
}





export function ScheduleInterviewSheet({
  open,
  onOpenChange,
  candidateId,
  candidateName,
  candidateEmail: profileEmail,
  candidatePhone,
  jobId,
  jobTitle,
  organizationId,
  jhsId,
  stageName,
  associationId,
  oldBookingId,
  onDeleted,
  withUserId,
  onCandidateChanged,
}: ScheduleInterviewSheetProps) {
  const { user } = useAuth();
  const { profile: me } = useUserProfile();
  const queryClient = useQueryClient();
  const isReschedule = !!oldBookingId;
  const [isDeleting, setIsDeleting] = useState(false);


  const [selectedInterviewer, setSelectedInterviewer] = useState<StageInterviewer | null>(null);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());
  const [selectedSlot, setSelectedSlot] = useState<{ start: string; end: string } | null>(null);
  const [selectedDuration, setSelectedDuration] = useState<number>(30);
  const [formatOption, setFormatOption] = useState<LocationKind>('video');
  const [siteAddress, setSiteAddress] = useState('');
  const [guestEmails, setGuestEmails] = useState<string[]>([]);
  // Sending is on by default: the candidate gets the confirmation email and calendar
  // invite. Off, only the panel does (and a reschedule doesn't email them the cancellation).
  const [invitation, setInvitation] = useState<InvitationDraft>(NEW_INVITATION);
  // Nobody to email until there's a valid address; the switch comes back on with it.
  const candidateAddress = useCandidateAddress(candidateId, profileEmail);
  const candidateEmail = candidateAddress.email;
  const sendToCandidate = invitation.send && !!candidateEmail;
  const candidateFirst = candidateName.trim().split(/\s+/)[0] || 'the candidate';

  const { data: tenantMembers } = useCustomerMembers(organizationId);

  /* ---------- The customer's people (2026-12-28) ---------- */
  const { data: client } = useJobClient(jobId, open);
  const clientPeople = useClientPeople(client?.id, open);
  const [customers, setCustomers] = useState<InterviewCustomer[]>([]);
  const [contactForm, setContactForm] = useState<(ClientContactStart & { role: CustomerRole }) | null>(null);

  const addCustomer = (contact: ClientContact, role: CustomerRole) =>
    setCustomers((list) =>
      list.some((c) => c.contact.id === contact.id)
        ? list.map((c) => (c.contact.id === contact.id ? { ...c, contact } : c))
        : [...list, { contact, role }],
    );
  const pickCustomer = (p: ClientPerson, role: CustomerRole) => {
    if (p.kind === 'saved') addCustomer(p.contact, role);
    // Known in Gio Sales, but not where they are yet: one form, once.
    else setContactForm({ role, name: p.person.name, title: p.person.title, email: p.person.email, salesContactId: p.person.id });
  };
  const newCustomer = (typed: string, role: CustomerRole) => setContactForm({ role, ...startFrom(typed) });
  const contactSaved = (saved: ClientContact) => {
    if (contactForm) addCustomer(saved, contactForm.role);
    setContactForm(null);
    if (client) void queryClient.invalidateQueries({ queryKey: clientPeopleKey(client.id) });
  };

  // A guest typed by email (or booked before contacts existed) who is a saved contact.
  useEffect(() => {
    const saved = (clientPeople.data?.contacts ?? []).filter((c) => guestEmails.includes(c.email.toLowerCase()));
    if (!saved.length) return;
    const emails = new Set(saved.map((c) => c.email.toLowerCase()));
    setGuestEmails((list) => list.filter((e) => !emails.has(e)));
    setCustomers((list) => [
      ...list,
      ...saved.filter((s) => !list.some((c) => c.contact.id === s.id)).map((contact) => ({ contact, role: 'guest' as const })),
    ]);
  }, [clientPeople.data, guestEmails]);

  const customerField = (role: CustomerRole): CustomerField | null =>
    client
      ? {
          client,
          options: clientPeopleList(clientPeople.data, [
            candidateEmail,
            ...guestEmails,
            ...customers.map((c) => c.contact.email),
          ]),
          chosen: customers.filter((c) => c.role === role).map((c) => c.contact),
          loading: clientPeople.isPending,
          note: clientPeople.isError
            ? `Couldn\u2019t load ${client.name}\u2019s people. You can still add someone new.`
            : clientPeople.data && !clientPeople.data.sales_reached
            ? 'Couldn\u2019t reach Gio Sales, so only saved contacts show.'
            : null,
          full: customers.length >= 10,
          onPick: (p) => pickCustomer(p, role),
          onNew: (q) => newCustomer(q, role),
          onEdit: (contact) => setContactForm({ role, contact }),
          onRemove: (id) => setCustomers((list) => list.filter((c) => c.contact.id !== id)),
        }
      : null;
  const customerInterviewers = customers.filter((c) => c.role === 'interviewer').map((c) => c.contact);

  const meetingType: 'google_meet' | 'custom' = formatOption === 'video' ? 'google_meet' : 'custom';
  const customLocation =
    formatOption === 'phone'
      ? "Phone — we'll dial out"
      : formatOption === 'onsite'
      ? siteAddress
      : '';
  // The zone the day grid, the summary and the invite use. Starts on yours.
  const [scheduleZone, setScheduleZone] = useState<string>(() => detectTimeZone());

  const { data: stageMeta } = useQuery({
    queryKey: ['stage-meta', jhsId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('job_hiring_stages')
        .select('id, interviewer_scheduling_mode')
        .eq('id', jhsId)
        .single();
      if (error) throw error;
      return data as { id: string; interviewer_scheduling_mode: 'any' | 'all' };
    },
    enabled: open && !!jhsId,
  });
  const schedulingMode: 'any' | 'all' =
    (stageMeta?.interviewer_scheduling_mode as 'any' | 'all') || 'any';
  const isGroupMode = schedulingMode === 'all' && !withUserId;

  const { data: interviewers, isLoading: loadingInterviewers } = useQuery({
    queryKey: ['stage-interviewers', jhsId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stage_interviewer_assignments')
        .select('id, member_id, assignment_type')
        .eq('job_hiring_stage_id', jhsId);
      if (error) throw error;
      if (!data || data.length === 0) return [];

      const memberIds = data.map((d) => d.member_id);
      const { data: members, error: memberError } = await supabase
        .from('members')
        .select('id, user_id')
        .in('id', memberIds);
      if (memberError) throw memberError;

      const userIds = members?.map((m) => m.user_id).filter(Boolean) || [];
      if (userIds.length === 0) return [];

      const { data: bookingConfigs, error: configError } = await supabase
        .from('booking_configurations')
        .select('*')
        .in('user_id', userIds);
      if (configError) throw configError;

      const { data: profiles, error: profileError } = await supabase
        .from('profiles')
        .select('user_id, first_name, last_name, avatar_url, timezone')
        .in('user_id', userIds);
      if (profileError) throw profileError;

      return data.map((interviewer) => {
        const member = members?.find((m) => m.id === interviewer.member_id);
        const userId = member?.user_id;
        return {
          ...interviewer,
          member_user_id: userId,
          profiles: profiles?.find((p) => p.user_id === userId) || null,
          booking_configurations:
            bookingConfigs?.find((bc) => bc.user_id === userId) || null,
        };
      }) as StageInterviewer[];
    },
    enabled: open,
  });

  const { data: hiringTeam } = useQuery({
    queryKey: ['job-hiring-team-for-scheduling', jobId],
    queryFn: async () => {
      const { data: assignments, error } = await supabase
        .from('job_assignments')
        .select('user_id')
        .eq('job_id', jobId)
        .is('deleted_at', null);
      if (error) throw error;
      const userIds = Array.from(new Set((assignments || []).map((a) => a.user_id).filter(Boolean)));
      if (userIds.length === 0) return [] as StageInterviewer[];

      const [{ data: profiles }, { data: bookingConfigs }] = await Promise.all([
        supabase
          .from('profiles')
          .select('user_id, first_name, last_name, avatar_url, timezone')
          .in('user_id', userIds),
        supabase.from('booking_configurations').select('*').in('user_id', userIds),
      ]);

      return userIds.map((uid) => ({
        id: `hiring-team-${uid}`,
        member_id: uid,
        assignment_type: 'manual' as const,
        member_user_id: uid,
        profiles: profiles?.find((p) => p.user_id === uid) || null,
        booking_configurations: bookingConfigs?.find((bc) => bc.user_id === uid) || null,
      })) as StageInterviewer[];
    },
    enabled: open && !!jobId,
  });

  const mergedInterviewers = useMemo(() => {
    const byUserId = new Map<string, StageInterviewer>();
    // Hiring team first (lowest priority assignment_type).
    (hiringTeam || []).forEach((i) => {
      if (i.member_user_id) byUserId.set(i.member_user_id, i);
    });
    // Stage assignments override (keep their assignment_type and id).
    (interviewers || []).forEach((i) => {
      if (i.member_user_id) byUserId.set(i.member_user_id, i);
    });
    return Array.from(byUserId.values());
  }, [interviewers, hiringTeam]);

  const availableInterviewers = useMemo(() => {
    return mergedInterviewers
      .filter((i) => i.assignment_type !== 'backup' && i.booking_configurations?.is_active)
      .sort((a, b) => {
        const order = { required: 1, optional: 2, manual: 3, backup: 4 } as const;
        const diff = order[a.assignment_type] - order[b.assignment_type];
        if (diff !== 0) return diff;
        return fullName(a).localeCompare(fullName(b));
      });
  }, [mergedInterviewers]);

  const interviewersWithoutBookingConfig = useMemo(() => {
    return mergedInterviewers
      .filter((i) => i.assignment_type !== 'backup' && !i.booking_configurations?.is_active)
      .map((i) => ({
        name: fullName(i),
        hasConfig: !!i.booking_configurations,
        isActive: i.booking_configurations?.is_active || false,
      }));
  }, [mergedInterviewers]);


  const groupInterviewers = useMemo(
    () => (isGroupMode ? availableInterviewers : []),
    [isGroupMode, availableInterviewers],
  );
  const groupConfigIds = useMemo(
    () => groupInterviewers.map((i) => i.booking_configurations!.id).filter(Boolean),
    [groupInterviewers],
  );

  // Add interview: start on the person it was opened for.
  useEffect(() => {
    if (!open || !withUserId || isReschedule || selectedInterviewer) return;
    const match = availableInterviewers.find((i) => i.member_user_id === withUserId);
    if (match) setSelectedInterviewer(match);
  }, [open, withUserId, isReschedule, availableInterviewers, selectedInterviewer]);

  useEffect(() => {
    if (!withUserId && !isGroupMode && availableInterviewers.length === 1 && !selectedInterviewer) {
      setSelectedInterviewer(availableInterviewers[0]);
    }
  }, [availableInterviewers, selectedInterviewer, isGroupMode, withUserId]);

  /* ---------- Reschedule: seed the sheet from the existing booking ---------- */
  const { data: oldBooking, isLoading: loadingOldBooking } = useQuery({
    queryKey: ['reschedule-source-booking', oldBookingId],
    enabled: open && !!oldBookingId,
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('scheduled_bookings')
        .select(
          'id, interviewer_id, candidate_email, scheduled_start, scheduled_end, duration_minutes, meeting_type, meeting_location, notes, booked_by, guest_emails, scheduled_booking_attendees(user_id), scheduled_booking_contacts(contact_id, email, name, role, time_zone)',
        )
        .eq('id', oldBookingId!)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as {
        id: string;
        interviewer_id: string | null;
        candidate_email: string | null;
        booked_by: string | null;
        scheduled_start: string;
        scheduled_end: string | null;
        duration_minutes: number | null;
        meeting_type: string | null;
        meeting_location: string | null;
        notes: string | null;
        guest_emails: string[] | null;
        scheduled_booking_attendees?: { user_id: string | null }[] | null;
        scheduled_booking_contacts?: {
          contact_id: string | null; email: string; name: string; role: CustomerRole; time_zone: string | null;
        }[] | null;
      } | null;
    },
  });

  const prefilledFromRef = useRef<string | null>(null);
  useEffect(() => {
    if (!open) {
      prefilledFromRef.current = null;
      return;
    }
    if (!oldBooking || prefilledFromRef.current === oldBooking.id) return;
    // Wait until interviewers are loaded so the panelist can be matched.
    if (!isGroupMode && availableInterviewers.length === 0) return;
    prefilledFromRef.current = oldBooking.id;

    const start = parseISO(oldBooking.scheduled_start);
    const duration =
      oldBooking.duration_minutes ||
      (oldBooking.scheduled_end
        ? Math.round(
            (parseISO(oldBooking.scheduled_end).getTime() - start.getTime()) / 60000,
          )
        : 30);

    if (!isGroupMode && oldBooking.interviewer_id) {
      const match = availableInterviewers.find(
        (i) => i.member_user_id === oldBooking.interviewer_id,
      );
      if (match) setSelectedInterviewer(match);
    }

    setSelectedDuration(duration);
    setSelectedDate(start);
    setCurrentMonth(startOfMonth(start));
    setSelectedSlot({
      start: start.toISOString(),
      end: new Date(start.getTime() + duration * 60 * 1000).toISOString(),
    });

    const loc = oldBooking.meeting_location || '';
    if (oldBooking.meeting_type === 'google_meet') {
      setFormatOption('video');
    } else if (/phone/i.test(loc)) {
      setFormatOption('phone');
    } else if (loc) {
      setFormatOption('onsite');
      setSiteAddress(loc);
    }

    // The customer's people come back as they were; the other guests by email.
    const people = (oldBooking.scheduled_booking_contacts ?? []).filter((c) => c.contact_id);
    const theirs = new Set(people.map((c) => c.email.toLowerCase()));
    setCustomers(
      people.map((c) => ({
        role: c.role,
        contact: {
          id: c.contact_id!, name: c.name, email: c.email, title: null,
          country: null, region: null, city: null, time_zone: c.time_zone || detectTimeZone(),
        },
      })),
    );
    setGuestEmails((oldBooking.guest_emails ?? []).map((e) => e.toLowerCase()).filter((e) => !theirs.has(e)));
    const note = withoutClash(oldBooking.notes);
    if (note) setInvitation((d) => ({ ...d, message: note }));
  }, [open, oldBooking, isGroupMode, availableInterviewers]);


  const displayedPanelists: StageInterviewer[] = useMemo(() => {
    if (isGroupMode) return groupInterviewers;
    return selectedInterviewer ? [selectedInterviewer] : [];
  }, [isGroupMode, groupInterviewers, selectedInterviewer]);

  // A day before and after the month, so a far zone's day at the month's edge still has its holds.
  const monthStart = addDays(startOfMonth(currentMonth), -1);
  const monthEnd = addDays(endOfMonth(currentMonth), 1);
  const { data: availabilityData, isLoading: isLoadingAvailability } = useBookingAvailability(
    isGroupMode ? undefined : selectedInterviewer?.booking_configurations?.id,
    monthStart,
    monthEnd,
    selectedDuration,
    scheduleZone,
    true,
    undefined,
    isGroupMode ? groupConfigIds : undefined,
  );

  /* ---------- WHEN section: the day grid, in the chosen zone ---------- */
  // The day shown is the picked calendar date, read in the chosen zone.
  const dayKey = selectedDate ? localDayKey(selectedDate) : null;
  const todayKey = zoneDayKey(new Date(), scheduleZone);

  // The booking being rescheduled must not count as a conflict against itself.
  const busyEvents = useMemo(() => {
    const all = (availabilityData?.busy_events || []) as BusyInterval[];
    if (!oldBooking) return all;
    const originStart = parseISO(oldBooking.scheduled_start).getTime();
    return all.filter((b) => Math.abs(new Date(b.start).getTime() - originStart) > 60 * 1000);
  }, [availabilityData, oldBooking]);

  const browserZone = useMemo(() => detectTimeZone(), []);
  const gridPanelists: GridPanelist[] = useMemo(
    () =>
      displayedPanelists.map((p) => {
        const person = {
          id: p.id,
          userId: p.member_user_id ?? null,
          name: fullName(p),
          avatarUrl: p.profiles?.avatar_url,
          initials: initials(p),
          timeZone: isValidTimeZone(p.profiles?.timezone) ? p.profiles!.timezone! : browserZone,
          busy: [] as BusyInterval[],
        };
        return { ...person, busy: holdsFor(person, busyEvents) };
      }),
    [displayedPanelists, busyEvents, browserZone],
  );
  // The customer's people beside them: their day is known, their calendar isn't.
  const gridPeople: GridPanelist[] = useMemo(
    () => [
      ...gridPanelists,
      ...customers.map(({ contact: c }) => ({
        id: `client-${c.id}`,
        userId: null,
        name: c.name,
        avatarUrl: null,
        initials: contactInitials(c.name),
        timeZone: isValidTimeZone(c.time_zone) ? c.time_zone : browserZone,
        busy: [] as BusyInterval[],
        outside: true,
      })),
    ],
    [gridPanelists, customers, browserZone],
  );

  const originWindow = useMemo(() => {
    if (!oldBooking || !dayKey) return null;
    const start = parseISO(oldBooking.scheduled_start);
    const end = oldBooking.scheduled_end
      ? parseISO(oldBooking.scheduled_end)
      : new Date(start.getTime() + (oldBooking.duration_minutes || 30) * 60000);
    const r = rangeOnDay(start, end, dayKey, scheduleZone);
    return r ? { startMin: r.startMin, duration: r.endMin - r.startMin } : null;
  }, [oldBooking, dayKey, scheduleZone]);

  const panelFree = useMemo(
    () => panelFreeWindows(gridPeople, dayKey, scheduleZone),
    [gridPeople, dayKey, scheduleZone],
  );

  const selectedStartMin = useMemo(() => {
    if (!selectedSlot || !dayKey) return null;
    const d = parseISO(selectedSlot.start);
    if (zoneDayKey(d, scheduleZone) !== dayKey) return null;
    return zoneMinuteOfDay(d, scheduleZone);
  }, [selectedSlot, dayKey, scheduleZone]);

  const setSelectionFrom = (startMin: number, duration = selectedDuration, key = dayKey) => {
    if (!key) return;
    const start = zoneWallToUtc(key, clampStart(startMin, duration), scheduleZone);
    const end = new Date(start.getTime() + duration * 60 * 1000);
    setSelectedSlot({ start: start.toISOString(), end: end.toISOString() });
  };

  const handleDurationChange = (d: number) => {
    setSelectedDuration(d);
    if (selectedStartMin !== null) setSelectionFrom(selectedStartMin, d);
  };

  // ‹ › on the grid: the next or previous day, keeping the time of day.
  const shiftDay = (days: number) => {
    if (!dayKey) return;
    const next = shiftDayKey(dayKey, days);
    if (next < todayKey) return;
    setSelectedDate(dayKeyToLocalDate(next));
    if (selectedStartMin !== null) setSelectionFrom(selectedStartMin, selectedDuration, next);
    else setSelectedSlot(null);
  };

  const overlaps = useMemo(() => {
    if (selectedStartMin === null) return [];
    return findOverlaps(
      gridPanelists,
      dayKey,
      scheduleZone,
      selectedStartMin,
      selectedStartMin + selectedDuration,
    );
  }, [gridPanelists, dayKey, scheduleZone, selectedStartMin, selectedDuration]);

  const overlapNote = overlaps.length
    ? `Overlaps ${overlaps.map((o) => `${o.name}'s ${o.title}`).join(' and ')}`
    : null;

  // Rescheduling an interview the candidate booked keeps their own notes as theirs.
  const candidatesNote = !!oldBooking && !oldBooking.booked_by && !!invitation.message.trim()
    && invitation.message.trim() === withoutClash(oldBooking.notes);
  const customerInterviewerNames = useMemo(
    () => customers.filter((c) => c.role === 'interviewer').map((c) => c.contact.name),
    [customers],
  );
  const invite = useMemo<Omit<CandidateInvite, 'note'>>(
    () => ({
      candidateName,
      headline: `${stageName} - ${jobTitle}`,
      hosts: [...gridPanelists.map((p) => p.name), ...customerInterviewerNames],
      start: gridPanelists.length ? selectedSlot?.start ?? '' : '',
      timeZone: scheduleZone,
      minutes: selectedDuration,
      place: meetingType === 'google_meet' ? { kind: 'meet' } : { kind: 'text', text: customLocation },
      noteFrom: candidatesNote ? null : [me?.first_name, me?.last_name].filter(Boolean).join(' ') || 'the hiring team',
      googleInvite: meetingType === 'google_meet',
    }),
    [candidateName, stageName, jobTitle, gridPanelists, customerInterviewerNames, selectedSlot, scheduleZone, selectedDuration, meetingType, customLocation, candidatesNote, me],
  );

  const jumpToFreeSlot = () => {
    const fits = panelFree.filter((w) => w.endMin - w.startMin >= selectedDuration);
    const after = fits.find((w) => selectedStartMin === null || w.startMin >= selectedStartMin);
    const fit = after ?? fits[0];
    if (fit) setSelectionFrom(fit.startMin);
  };

  const zoneTime = (iso: string, opts: Intl.DateTimeFormatOptions) =>
    formatInTimeZone(iso, scheduleZone, opts);

  // A new zone relabels the grid; a time already picked stays the same moment.
  const handleZoneChange = (zone: string) => {
    if (selectedSlot) setSelectedDate(dayKeyToLocalDate(zoneDayKey(selectedSlot.start, zone)));
    setScheduleZone(zone);
  };

  // The picked time on the clocks of panelists who live in another zone.
  const elsewhere = useMemo(() => {
    if (!selectedSlot) return [];
    const seen = new Set<string>();
    return gridPeople
      .filter((p) => p.timeZone !== scheduleZone)
      .map((p) => ({
        name: p.name.split(' ')[0],
        time: formatInTimeZone(selectedSlot.start, p.timeZone, { hour: 'numeric', minute: '2-digit' }),
      }))
      .filter((e) => (seen.has(e.name) ? false : (seen.add(e.name), true)));
  }, [selectedSlot, gridPeople, scheduleZone]);

  // Customers for whom the picked time falls outside 8 AM to 8 PM.
  const outsideTheirDay = useMemo(() => {
    if (selectedStartMin === null || !dayKey) return [];
    const end = selectedStartMin + selectedDuration;
    return gridPeople
      .filter((p) => p.outside && offHoursOnDay(dayKey, scheduleZone, p.timeZone).some((r) => selectedStartMin < r.endMin && end > r.startMin))
      .map((p) => p.name.split(' ')[0]);
  }, [gridPeople, dayKey, scheduleZone, selectedStartMin, selectedDuration]);
  const customerNames = customers.map((c) => c.contact.name.split(' ')[0]);

  useEffect(() => {
    if (selectedDate && selectedDate.getMonth() !== currentMonth.getMonth()) {
      setCurrentMonth(startOfMonth(selectedDate));
    }
  }, [selectedDate]);

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      candidate_name: candidateName,
      candidate_email: candidateEmail,
      candidate_phone: candidatePhone || '',
      notes: '',
    },
  });

  // The sheet is mounted before it opens and outlives edits to the profile, so
  // the candidate's details come from the profile each time it opens (and if
  // they change while it's open). The sheet never edits them itself.
  useEffect(() => {
    if (!open) return;
    form.setValue('candidate_name', candidateName);
    form.setValue('candidate_email', candidateEmail);
    form.setValue('candidate_phone', candidatePhone || '');
  }, [open, candidateName, candidateEmail, candidatePhone, form]);

  const createBookingMutation = useMutation({
    mutationFn: async (bookingData: any) => {
      const { data, error } = await supabase.functions.invoke('create-booking', {
        body: bookingData,
      });
      if (error) {
        let serverMessage = error.message;
        try {
          const body = await (error as any).context?.json?.();
          if (body?.error) serverMessage = body.error;
        } catch (_) {}
        throw new Error(serverMessage);
      }
      return data;
    },
    onSuccess: async (result: { candidate_email_failed?: boolean; customers_failed?: string[] } | null) => {
      const successName = [
        isGroupMode
          ? displayedPanelists.map(fullName).join(', ')
          : selectedInterviewer?.profiles?.first_name || 'interviewer',
        ...customerInterviewers.map((c) => c.name.split(' ')[0]),
      ].join(' and ');
      const unreached = result?.customers_failed ?? [];
      toast({
        title: isReschedule ? 'Interview Rescheduled' : 'Interview Scheduled',
        description: unreached.length && !(sendToCandidate && result?.candidate_email_failed)
          ? `Interview scheduled, but the email to ${unreached.join(' and ')} couldn\u2019t be sent. Send them the details yourself.`
          : sendToCandidate && result?.candidate_email_failed
          ? `Interview scheduled, but the email to ${candidateFirst} couldn\u2019t be sent. Email them the details yourself.`
          : sendToCandidate
          ? `Interview scheduled with ${successName} for ${stageName}.`
          : `Interview scheduled with ${successName} for ${stageName} · ${candidateFirst} wasn\u2019t sent an invite.`,
      });

      if (oldBookingId && selectedSlot) {
        try {
          const { error } = await supabase.functions.invoke('cancel-booking', {
            body: {
              booking_id: oldBookingId,
              ...(sendToCandidate ? {} : { notify_candidate: false }),
              reason: `Rescheduled to ${zoneTime(selectedSlot.start, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}`,
            },
          });
          if (error) throw error;
          toast({
            title: 'Previous Interview Cancelled',
            description: 'The old interview time has been cancelled.',
          });
        } catch (error: any) {
          console.error('Failed to cancel old booking:', error);
          toast({
            variant: 'destructive',
            title: 'Warning',
            description:
              'New interview scheduled, but failed to cancel previous one. Please cancel it manually.',
          });
        }
      }

      queryClient.invalidateQueries({ queryKey: ['scheduled-bookings'] });
      queryClient.invalidateQueries({ queryKey: ['activity-feed'] });
      queryClient.invalidateQueries({ queryKey: ['stage-bookings', jhsId, candidateId] });

      setSelectedInterviewer(null);
      setSelectedDate(new Date());
      setSelectedSlot(null);
      setScheduleZone(detectTimeZone());
      setSelectedDuration(30);
      setFormatOption('video');
      setSiteAddress('');
      setGuestEmails([]);
      setCustomers([]);
      setContactForm(null);
      setInvitation(NEW_INVITATION);
      onOpenChange(false);
    },
    onError: (error: any) => {
      const errorMessage = error?.message || '';
      const isConflict =
        errorMessage.includes('409') || errorMessage.includes('no longer available');
      toast({
        variant: 'destructive',
        title: 'Booking Failed',
        description: isConflict
          ? 'That time is already booked for this interviewer. Please choose another time.'
          : error.message || 'Failed to schedule interview. Please try again.',
      });
    },
  });

  const handleSubmit = form.handleSubmit(async (formData) => {
    if (!selectedSlot) {
      toast({
        variant: 'destructive',
        title: 'Pick a time',
        description: 'Choose a free slot before sending the invite.',
      });
      return;
    }
    if (isGroupMode) {
      if (groupConfigIds.length < 2) {
        toast({
          variant: 'destructive',
          title: 'Not enough panelists',
          description: 'Group scheduling needs at least 2 interviewers.',
        });
        return;
      }
    } else if (!selectedInterviewer?.booking_configurations) {
      toast({
        variant: 'destructive',
        title: 'Pick who hosts',
        description: 'Choose an interviewer from your team: the event and the Meet link come from their calendar.',
      });
      return;
    }

    const primaryConfigId = isGroupMode
      ? groupConfigIds[0]
      : selectedInterviewer!.booking_configurations!.id;

    await createBookingMutation.mutateAsync({
      booking_config_id: primaryConfigId,
      ...(isGroupMode && { booking_config_ids: groupConfigIds }),
      candidate_name: formData.candidate_name,
      candidate_email: formData.candidate_email,
      candidate_phone: formData.candidate_phone || null,
      candidate_timezone: scheduleZone,
      scheduled_start: selectedSlot.start,
      scheduled_end: new Date(
        new Date(selectedSlot.start).getTime() + selectedDuration * 60 * 1000,
      ).toISOString(),
      duration_minutes: selectedDuration,
      // What the candidate reads. Folded away with sending off, so it isn't sent then.
      notes: (sendToCandidate && invitation.message.trim()) || null,
      job_id: jobId,
      candidate_id: candidateId,
      job_candidate_association_id: associationId,
      job_hiring_stage_id: jhsId,
      booked_by_user_id: user?.id,
      send_invitation: sendToCandidate,
      invitation: {
        subject: sendToCandidate ? invitation.subject.trim() : '',
        files: sendToCandidate
          ? await Promise.all(
              invitation.files.map(async (f) => ({
                filename: f.name,
                content: await fileToBase64(f),
                content_type: f.type || 'application/octet-stream',
              })),
            )
          : [],
        scorecard_link: invitation.scorecardLink,
        note_taker: invitation.noteTaker,
        reminder: invitation.reminder,
        // For the interviewers only: it names what's on their calendar.
        clash: overlapNote,
        note_is_candidates: candidatesNote,
        customers: customers.map((c) => ({ contact_id: c.contact.id, role: c.role })),
      },
      meeting_type_preference: meetingType,
      custom_meeting_location: meetingType === 'custom' ? customLocation : null,
      guest_emails: guestEmails.length > 0 ? guestEmails : undefined,
    });
  });

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      setSelectedInterviewer(null);
      setSelectedDate(new Date());
      setSelectedSlot(null);
      setScheduleZone(detectTimeZone());
      setSelectedDuration(30);
      setFormatOption('video');
      setSiteAddress('');
      setGuestEmails([]);
      setCustomers([]);
      setContactForm(null);
      setInvitation(NEW_INVITATION);
      prefilledFromRef.current = null;
    }

    onOpenChange(newOpen);
  };

  const hostFirst = displayedPanelists[0] ? fullName(displayedPanelists[0]).split(' ')[0] : null;
  const andModeBlocked = isGroupMode && groupConfigIds.length < 2;

  const kicker = isReschedule
    ? `RESCHEDULE · ${stageName}`
    : withUserId
    ? `ADD INTERVIEW · ${stageName}`
    : `PIPELINE · ${stageName}`;
  const primaryLabel = !sendToCandidate
    ? (isReschedule ? 'Reschedule interview' : 'Schedule interview')
    : isReschedule ? 'Send new invite' : 'Send invite';
  const titleText = isReschedule ? 'Reschedule interview' : 'Schedule interview';

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent className="w-full sm:max-w-[760px] p-0 flex flex-col">
        <header className="px-6 pt-6 pb-4 border-b border-virgilio-border">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="text-[10.5px] font-inter font-semibold uppercase tracking-[0.08em] text-virgilio-purple truncate">
                {kicker}
              </div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <SheetTitle className="text-h2 text-virgilio-text">{titleText}</SheetTitle>
                <Badge tone="lilac" size="sm">
                  <CheckCircle2 className="h-3 w-3" />
                  Calendar-aware
                </Badge>
              </div>
              <div className="flex items-center gap-2 min-w-0 pt-1">
                <Avatar className="h-6 w-6 shrink-0">
                  <AvatarFallback className="text-[10px]">
                    {candidateName
                      .split(' ')
                      .map((n) => n[0])
                      .slice(0, 2)
                      .join('')
                      .toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <p className="mb-0 min-w-0 text-[13px] leading-5 text-virgilio-muted line-clamp-2 sm:line-clamp-1">
                  <span className="font-poppins font-medium text-virgilio-text">{candidateName}</span>
                  {' '}· {jobTitle} · {selectedDuration} min
                </p>
              </div>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 bg-[#FAFAF7]">
          {loadingInterviewers ? (
            <div className="space-y-4">
              <Skeleton className="h-32 w-full rounded-2xl" />
              <Skeleton className="h-64 w-full rounded-2xl" />
            </div>
          ) : andModeBlocked ? (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                <strong>Group scheduling (AND-mode)</strong> requires at least 2 interviewers with
                active booking links.
                {interviewersWithoutBookingConfig.length > 0 && (
                  <>
                    {' '}
                    Configure availability for:{' '}
                    <strong>
                      {interviewersWithoutBookingConfig.map((i) => i.name).join(', ')}
                    </strong>
                    .
                  </>
                )}
              </AlertDescription>
            </Alert>
          ) : (
            <div>
              <CandidateEmailCard
                candidateId={candidateId}
                first={candidateFirst}
                raw={candidateAddress.raw}
                what="interview"
                onAdded={(email) => {
                  candidateAddress.add(email);
                  onCandidateChanged?.();
                }}
              />
            <Form {...form}>
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Who's in the interview: what it's for is in the header. */}
                <SectionCard label="WHO">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2 min-w-0">
                      <div className="flex h-5 items-center">
                        <Label className="text-form-label text-virgilio-muted">
                          Interviewers <span className="text-destructive">*</span>
                        </Label>
                      </div>
                      {isGroupMode && !client ? (
                        <div className="flex flex-wrap gap-2 items-center">
                          {displayedPanelists.map((p) => (
                            <Badge key={p.id} tone="purple" size="md">
                              {fullName(p)}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <TooltipProvider>
                          <PanelistComboField
                            selected={displayedPanelists}
                            available={isGroupMode ? [] : availableInterviewers}
                            unavailable={isGroupMode ? [] : interviewersWithoutBookingConfig}
                            onSelect={(p) => setSelectedInterviewer(p)}
                            onRemove={() => setSelectedInterviewer(null)}
                            customers={customerField('interviewer')}
                            fixed={isGroupMode}
                          />
                        </TooltipProvider>
                      )}
                      <p className="mb-0 text-body-xs text-virgilio-muted">
                        {customerInterviewers.length === 0
                          ? 'Calendars sync from Google Workspace.'
                          : hostFirst
                          ? `${hostFirst} hosts: the event and Meet link come from ${hostFirst}\u2019s calendar.`
                          : 'Add who hosts from your team: the event comes from their calendar.'}
                      </p>
                    </div>
                    <div className="space-y-2 min-w-0 pt-4 border-t border-virgilio-border/70 sm:pt-0 sm:border-t-0 sm:pl-4 sm:border-l">
                      <div className="flex h-5 items-center justify-between gap-3">
                        <Label className="text-form-label text-virgilio-muted">
                          Guests <span className="text-virgilio-muted/70">(optional)</span>
                        </Label>
                        <span className="text-[11px] font-inter text-virgilio-muted tabular-nums">
                          {guestEmails.length + customers.filter((c) => c.role === 'guest').length}/10
                        </span>
                      </div>
                      <GuestComboField
                        emails={guestEmails}
                        onChange={setGuestEmails}
                        members={tenantMembers}
                        excludeEmails={[candidateEmail, ...customers.map((c) => c.contact.email)]}
                        customers={customerField('guest')}
                      />
                      <p className="mb-0 text-body-xs text-virgilio-muted">
                        Guests get the calendar invite too.
                      </p>
                    </div>
                  </div>
                </SectionCard>

                <SectionCard
                  label="WHERE & WHEN"
                  rightSlot={
                    <Badge tone="green" dot pulse size="sm">
                      Live check
                    </Badge>
                  }
                >
                  {/* The fields on the left, the day on the right; the summary sits under the
                      fields on a computer and under the calendar on a phone. */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-[234px_minmax(0,1fr)] sm:grid-rows-[auto_1fr]">
                    <div className="min-w-0 space-y-3">
                      <div className="space-y-2">
                        <div className="grid grid-cols-[minmax(0,1fr)_92px] gap-2">
                          <div className="flex min-w-0 flex-col gap-1.5">
                            <Label className="text-form-label text-virgilio-muted">
                              Location <span className="text-destructive">*</span>
                            </Label>
                            <Select
                              value={formatOption}
                              onValueChange={(v) => setFormatOption(v as LocationKind)}
                            >
                              <SelectTrigger aria-label="Location">
                                <SelectValue>
                                  <span className="flex min-w-0 items-center gap-2">
                                    {locationIcon(formatOption, 16)}
                                    <span className="truncate">{LOCATIONS[formatOption].label}</span>
                                  </span>
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                {LOCATION_KINDS.map((kind) => (
                                  <SelectItem key={kind} value={kind} textValue={LOCATIONS[kind].label}>
                                    <span className="flex min-w-0 items-center gap-2">
                                      {locationIcon(kind, 20)}
                                      {LOCATIONS[kind].label}
                                      <span className="text-[12px] text-virgilio-muted">
                                        {LOCATIONS[kind].hint}
                                      </span>
                                    </span>
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="flex min-w-0 flex-col gap-1.5">
                            <Label className="text-form-label text-virgilio-muted">Duration</Label>
                            <Select
                              value={String(selectedDuration)}
                              onValueChange={(v) => handleDurationChange(parseInt(v))}
                            >
                              <SelectTrigger aria-label="Duration" className="px-2.5 tabular-nums">
                                <SelectValue>{selectedDuration} min</SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                {durationOptions(selectedDuration).map((d) => (
                                  <SelectItem key={d} value={String(d)}>
                                    {d} min
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        {formatOption === 'onsite' && (
                          <Input
                            aria-label="Address"
                            value={siteAddress}
                            onChange={(e) => setSiteAddress(e.target.value)}
                            placeholder="Address, e.g. 228 Park Ave, NYC"
                            className="h-[var(--input-height)] rounded-brand"
                          />
                        )}
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <Label className="text-form-label text-virgilio-muted">Date</Label>
                        <DatePickerVirgilio
                          value={selectedDate || undefined}
                          onChange={(d) => {
                            setSelectedDate(d);
                            setSelectedSlot(null);
                          }}
                          minDate={new Date()}
                          className="!h-[var(--input-height)] !min-h-0 w-full rounded-brand !py-0"
                        />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <Label className="text-form-label text-virgilio-muted">Time zone</Label>
                        <TimezonePicker
                          value={scheduleZone}
                          onChange={handleZoneChange}
                          detected={browserZone}
                          className="h-[var(--input-height)] rounded-brand text-sm"
                        />
                      </div>
                    </div>

                    <div className="min-w-0 sm:col-start-2 sm:row-span-2 sm:row-start-1">
                      <DayTimeGrid
                        dayKey={dayKey}
                        timeZone={scheduleZone}
                        panelists={gridPeople}
                        durationMinutes={selectedDuration}
                        selectedStartMin={selectedStartMin}
                        onSelectStartMin={(m) => setSelectionFrom(m)}
                        onDurationChange={handleDurationChange}
                        onShiftDay={shiftDay}
                        canGoBack={!!dayKey && dayKey > todayKey}
                        isLoading={isLoadingAvailability || loadingOldBooking}
                        originStartMin={originWindow?.startMin ?? null}
                        originDurationMinutes={originWindow?.duration ?? null}
                      />
                    </div>

                    <div className="min-w-0 space-y-2 sm:col-start-1 sm:row-start-2 sm:self-end">
                      {gridPanelists.length > 0 && !isLoadingAvailability && (
                        <p className="mb-0 text-body-xs text-virgilio-muted">
                          {panelFree.length === 0
                            ? 'No time this day when the whole panel is free in their working hours.'
                            : `${panelFree.length} ${panelFree.length === 1 ? 'time' : 'times'} this day when the whole panel is free in their working hours.`}{' '}
                          You can still book any time, even over a busy time.
                        </p>
                      )}

                      {/* Overlap notice — informational only, never gates submit */}
                      <div
                        className="flex flex-wrap items-start gap-x-2 gap-y-1.5 rounded-[9px] border"
                        style={{
                          padding: '9px 12px',
                          background: overlaps.length ? '#FFFBEB' : '#F6F2FF',
                          borderColor: overlaps.length ? '#FDE68A' : '#EDE4FF',
                        }}
                      >
                        {overlaps.length ? (
                          <Layers className="h-3.5 w-3.5 mt-px shrink-0" style={{ color: '#B45309' }} />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 mt-px shrink-0" style={{ color: '#6F3FF5' }} />
                        )}
                        <p
                          className="mb-0 text-[11.5px] leading-4 font-inter min-w-0 flex-[1_0_calc(100%-22px)]"
                          style={{ color: overlaps.length ? '#92400E' : '#5B2FD1' }}
                        >
                          {selectedSlot && dayKey && selectedStartMin !== null ? (
                            <>
                              <span className="font-semibold tabular-nums">
                                {minuteLabel(dayKey, selectedStartMin, scheduleZone)} –{' '}
                                {minuteLabel(dayKey, selectedStartMin + selectedDuration, scheduleZone)}{' '}
                                {zoneAbbr(scheduleZone, selectedSlot.start)}
                              </span>
                              {elsewhere.length > 0 && (
                                <span className="tabular-nums">
                                  {' '}
                                  · {elsewhere.map((e) => `${e.time} for ${e.name}`).join(', ')}
                                </span>
                              )}
                              {overlaps.length ? (
                                <>
                                  {' '}
                                  · overlaps{' '}
                                  {overlaps.map((o) => `${o.name}'s ${o.title}`).join(' and ')}. You
                                  can still book it: Gio tells the interviewers, not {candidateFirst}.
                                </>
                              ) : customers.length ? (
                                <> · your team is free. Gio can&rsquo;t see {customerNames.join(' and ')}&rsquo;s calendar{customerNames.length > 1 ? 's' : ''}.</>
                              ) : (
                                <> · everyone on the panel is free.</>
                              )}
                              {outsideTheirDay.length > 0 && (
                                <span className="font-semibold"> Outside working hours for {outsideTheirDay.join(' and ')}.</span>
                              )}
                            </>
                          ) : (
                            'Click the day grid to place the interview.'
                          )}
                        </p>
                        {overlaps.length > 0 && (
                          <button
                            type="button"
                            onClick={jumpToFreeSlot}
                            className="ml-[22px] shrink-0 bg-white rounded-[7px] px-2 text-[11px] font-inter font-medium"
                            style={{ height: 24, border: '1px solid #FDE68A', color: '#92400E' }}
                          >
                            Use a free slot
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </SectionCard>

                <InvitationCard
                  draft={{ ...invitation, send: sendToCandidate }}
                  canSend={!!candidateEmail}
                  onChange={(patch) => setInvitation((d) => ({ ...d, ...patch }))}
                  invite={invite}
                  email={candidateEmail}
                  eventTitle={`${stageName} with ${candidateName} - ${jobTitle}`}
                />
              </form>
            </Form>
            </div>
          )}
        </div>

        <footer className="border-t border-virgilio-border bg-white px-6 py-3 flex items-center justify-between gap-3">
          <div className="text-body-xs text-virgilio-muted hidden sm:flex items-center gap-1.5 min-w-0">
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {!sendToCandidate
                ? meetingType === 'google_meet'
                  ? 'Sends a Google Meet invite to the panelists only'
                  : 'Sends an invite with the custom location to the panelists only'
                : meetingType === 'google_meet'
                ? 'Sends a Google Meet invite to candidate + panelists'
                : 'Sends an invite with the custom location'}
            </span>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            {isReschedule && (
              <Button
                variant="ghost"
                icon={CalendarX}
                loading={isDeleting}
                onClick={async () => {
                  if (!oldBookingId) return;
                  // C12 (Block B §16, Pattern 1): this cancels the booking, as everywhere
                  // else; cancel-booking emails the candidate, the lead interviewer and
                  // any guests, and deletes the Google event the panel is on.
                  const name = candidateName.trim();
                  const first = name.split(/\s+/)[0] || 'The candidate';
                  const panel = new Set(
                    [oldBooking?.interviewer_id, ...(oldBooking?.scheduled_booking_attendees ?? []).map((a) => a.user_id)].filter(Boolean),
                  ).size;
                  const when = oldBooking?.scheduled_start
                    ? zoneTime(oldBooking.scheduled_start, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })
                    : null;
                  const guests = oldBooking?.guest_emails?.length ? ' and the guests' : '';
                  // Booked without an email for the candidate: they aren't written to.
                  const told = `${oldBooking?.candidate_email ? `${first}, the` : 'The'} ${panel > 1 ? 'lead ' : ''}interviewer${guests}`;
                  const verb = oldBooking?.candidate_email || guests ? 'are' : 'is';
                  const emailed = `${told} ${verb} emailed, and the event comes off Google Calendar${panel > 1 ? ` for all ${panel} panelists` : ''}.`;
                  const ok = await confirmDestructive({
                    icon: CalendarX,
                    title: name ? `Cancel the interview with ${name}?` : 'Cancel this interview?',
                    description: `${stageName}${when ? `, ${when}` : ''}. ${emailed} ${first} stays in ${stageName}. This can\u2019t be undone.`,
                    confirmLabel: 'Cancel interview',
                    cancelLabel: 'Keep interview',
                  });
                  if (!ok) return;
                  setIsDeleting(true);
                  try {
                    const { error } = await supabase.functions.invoke('cancel-booking', {
                      body: { booking_id: oldBookingId, reason: 'Interview cancelled by recruiter' },
                    });
                    if (error) throw error;
                    toast({ title: 'Interview cancelled', description: oldBooking?.candidate_email ? 'Everyone on it has been told.' : `${first} has no email on this interview, so tell them yourself.` });
                    queryClient.invalidateQueries({ queryKey: ['scheduled-bookings'] });
                    queryClient.invalidateQueries({ queryKey: ['stage-bookings', jhsId, candidateId] });
                    onDeleted?.();
                    handleOpenChange(false);
                  } catch {
                    toast({ variant: 'destructive', title: 'Couldn\u2019t cancel the interview', description: 'It\u2019s still booked and nobody was emailed; try again.' });
                  } finally {
                    setIsDeleting(false);
                  }
                }}
                className="text-[#DC2626] hover:bg-[#FEF2F2]"
              >
                Cancel interview
              </Button>
            )}

            <Button variant="ghost" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="secondary" icon={Save} disabled title="Coming soon" className="hidden sm:inline-flex">
              Save as draft
            </Button>
            <Button
              onClick={handleSubmit}
              icon={Send}
              loading={createBookingMutation.isPending}
              disabled={
                andModeBlocked ||
                !selectedSlot ||
                (!isGroupMode && !selectedInterviewer)
              }
            >
              {primaryLabel}
            </Button>
          </div>
        </footer>
        {client && (
          <ClientContactDialog
            client={client}
            start={contactForm}
            onClose={() => setContactForm(null)}
            onSaved={contactSaved}
            saveLabel={contactForm?.contact ? 'Save' : 'Save and add'}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
