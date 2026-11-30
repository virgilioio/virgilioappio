import { EMPLOYMENT_TYPES } from './employmentTypes.ts'

/**
 * The screening questions Talent Apply shows (2026-11-30). The same questions the
 * careers form shows: the post's own rows in job_posting_application_fields, of any
 * source (library or custom), in their order; a post with none uses the questions
 * kept inline at details.application_fields, without the basics (name, email,
 * phone, LinkedIn, résumé) the form asks for itself. Talent.com can't take uploads,
 * so audio, video and file questions are left out. Answers come back keyed by the
 * question's id (talent-apply-webhook). Pure, so the endpoint and its tests agree.
 */

export interface PostingFieldRow {
  id: string
  field_label: string | null
  field_type: string | null
  is_required: boolean | null
  field_config?: Record<string, unknown> | null
}

export interface FieldOption {
  value: string
  label: string
}

export interface TalentQuestion {
  id: string
  type: 'text' | 'textarea' | 'select' | 'multiselect' | 'number' | 'date' | 'url' | 'email' | 'phone'
  question: string
  required: boolean
  options?: FieldOption[]
  limit?: number
}

const UPLOADS = new Set(['audio', 'video', 'file'])
const BASICS = new Set(['full_name', 'email', 'phone', 'linkedin', 'resume'])

const YES_NO: FieldOption[] = [
  { value: 'true', label: 'Yes' },
  { value: 'false', label: 'No' },
]
const WORK_LOCATIONS: FieldOption[] = [
  { value: 'remote', label: 'Remote' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'onsite', label: 'On-site' },
]

const PERIODS: Record<string, string> = { monthly: 'per month', annual: 'per year', annually: 'per year', yearly: 'per year', hourly: 'per hour' }

function scoreOptions(config: Record<string, unknown>): FieldOption[] {
  const max = Number(config.max) >= 2 && Number(config.max) <= 10 ? Math.floor(Number(config.max)) : 5
  const minLabel = typeof config.min_label === 'string' ? config.min_label.trim() : ''
  const maxLabel = typeof config.max_label === 'string' ? config.max_label.trim() : ''
  return Array.from({ length: max }, (_, i) => {
    const n = String(i + 1)
    const note = i === 0 && minLabel ? ` (${minLabel})` : i === max - 1 && maxLabel ? ` (${maxLabel})` : ''
    return { value: n, label: `${n}${note}` }
  })
}

/** One question as Talent Apply reads it, or null when Talent.com can't ask it. */
export function talentQuestion(row: PostingFieldRow, options: FieldOption[] = []): TalentQuestion | null {
  const type = (row.field_type ?? 'text').toLowerCase()
  const label = (row.field_label ?? '').trim()
  if (!label || UPLOADS.has(type) || type === 'recruiter') return null
  const config = (row.field_config ?? {}) as Record<string, unknown>
  const base = { id: row.id, question: label, required: !!row.is_required }

  switch (type) {
    case 'textarea':
    case 'longtext':
      return { ...base, type: 'textarea', limit: 2000 }
    case 'select':
    case 'singleselect':
    case 'radio':
      return options.length ? { ...base, type: 'select', options } : { ...base, type: 'text' }
    case 'checkbox_group':
    case 'multiselect':
    case 'multi_select':
      return options.length ? { ...base, type: 'multiselect', options } : { ...base, type: 'text' }
    case 'checkbox':
    case 'yes_no':
    case 'yesno':
      return { ...base, type: 'select', options: YES_NO }
    case 'score':
      return { ...base, type: 'select', options: scoreOptions(config) }
    case 'employment_type':
      return { ...base, type: 'select', options: EMPLOYMENT_TYPES.map((t) => ({ value: t.value, label: t.label })) }
    case 'work_location':
      return { ...base, type: 'select', options: WORK_LOCATIONS }
    case 'salary': {
      const currency = typeof config.currency === 'string' && /^[A-Za-z]{3}$/.test(config.currency) ? config.currency.toUpperCase() : ''
      const period = typeof config.period === 'string' ? PERIODS[config.period.toLowerCase()] ?? '' : ''
      const unit = [currency, period].filter(Boolean).join(' ')
      return { ...base, type: 'number', question: unit ? `${label} (${unit})` : label }
    }
    case 'location':
      return { ...base, type: 'text', question: `${label} (city, country)` }
    case 'shorttext':
      return { ...base, type: 'text' }
    case 'number':
      return { ...base, type: 'number' }
    case 'date':
      return { ...base, type: 'date' }
    case 'url':
    case 'linkedin':
      return { ...base, type: 'url' }
    case 'email':
      return { ...base, type: 'email' }
    case 'phone':
      return { ...base, type: 'phone' }
    default:
      return { ...base, type: 'text' }
  }
}

function inlineOptions(item: Record<string, unknown>): FieldOption[] {
  // The wizard keeps a question's choices on the question; older ones under config.
  const list = item.options ?? (item.config as { options?: unknown } | null)?.options
  if (!Array.isArray(list)) return []
  return list
    .map((o) => {
      if (typeof o === 'string') return o.trim() ? { value: o.trim(), label: o.trim() } : null
      if (o && typeof o === 'object') {
        const r = o as Record<string, unknown>
        const label = String(r.label ?? r.value ?? '').trim()
        const value = String(r.value ?? r.label ?? '').trim()
        return label && value ? { value, label } : null
      }
      return null
    })
    .filter((o): o is FieldOption => o !== null)
}

/**
 * Every question the post's careers form asks, as Talent Apply reads them.
 * `rows` in display order; `optionsByField` the choices of select-type rows.
 */
export function talentQuestions(
  rows: PostingFieldRow[],
  optionsByField: Record<string, FieldOption[]>,
  inline: unknown,
): TalentQuestion[] {
  if (rows.length > 0) {
    return rows.map((r) => talentQuestion(r, optionsByField[r.id] ?? [])).filter((q): q is TalentQuestion => q !== null)
  }
  if (!Array.isArray(inline)) return []
  return inline
    .filter((it) => it && typeof it === 'object' && !BASICS.has(String((it as { id?: unknown }).id)))
    .map((it) => {
      const r = it as Record<string, unknown>
      return talentQuestion(
        {
          id: String(r.id ?? ''),
          field_label: String(r.label ?? r.id ?? ''),
          field_type: String(r.type ?? 'text'),
          is_required: !!r.required,
          field_config: (r.config as Record<string, unknown>) ?? null,
        },
        inlineOptions(r),
      )
    })
    .filter((q): q is TalentQuestion => q !== null && q.id !== '')
}
