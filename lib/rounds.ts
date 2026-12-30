// Facility rounds: pattern -> dated occurrences (pure; no DB). Dates are 'YYYY-MM-DD'
// strings and arithmetic happens at UTC midnight, so no time zone or DST can shift a day.

import { ymdInTz } from './claims'

export type Frequency = 'weekly' | 'biweekly'
/** The most significant change in a day's row; the new* fields say what actually changes. */
export type ExceptionType = 'cancelled' | 'rescheduled' | 'relocated' | 'provider_swap' | 'note'

export interface Pattern {
  frequency: Frequency
  daysOfWeek: number[]            // 0=Sun ... 6=Sat
  startDate: string
  endDate: string | null
  biweeklyAnchor: string | null   // Monday of the first active week
  oneOff: boolean
}

export interface ScheduleException {
  id: string
  type: ExceptionType
  date: string
  newDate?: string
  newProviderId?: string
  newProviderName?: string
  newProviderCredentials?: string
  newFacilityId?: string
  newFacilityName?: string
  note?: string
}

export interface Schedule extends Pattern {
  id: string
  providerId: string
  providerName: string
  providerCredentials: string
  facilityId: string
  facilityName: string
  practiceId: string
  practiceName: string
  exceptions: ScheduleException[]
}

export interface Occurrence {
  date: string
  providerId: string
  providerName: string
  providerCredentials: string
  facilityId: string
  facilityName: string
  practiceId: string
  practiceName: string
  scheduleId: string
  isOneOff: boolean
  exception?: Omit<ScheduleException, 'date' | 'newProviderCredentials'> & {
    originalDate: string
    originalProviderId: string
    originalProviderName: string
    originalFacilityId: string
    originalFacilityName: string
  }
}

// ── dates ────────────────────────────────────────────────────────────────────
const DAY = 86_400_000
const ms = (d: string) => Date.parse(`${d}T00:00:00Z`)
export const toYmd = (d: Date) => d.toISOString().slice(0, 10)
export const toDate = (d: string) => new Date(ms(d))
export const addDays = (d: string, n: number) => toYmd(new Date(ms(d) + n * DAY))
export const dayOfWeek = (d: string) => new Date(ms(d)).getUTCDay()
export const mondayOf = (d: string) => addDays(d, -((dayOfWeek(d) + 6) % 7))
export const isYmd = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(ms(v)) && toYmd(toDate(v)) === v
/** Today where the practice is, whatever zone the server or browser is in. */
export const todayYmd = () => ymdInTz(new Date(), 'America/New_York')
export const fmtDay = (d: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) =>
  toDate(d).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' })

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
/** "Mon, Wed, Fri" (Monday first). */
export const dayList = (days: number[]) => [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(d => DAY_NAMES[d]).join(', ')

/** "Dr. Lopez" for doctors; other providers by their full name. */
export const providerLabel = (p: { firstName: string; lastName: string; credentials?: string | null }) =>
  /\b(DPM|MD|DO)\b/i.test(p.credentials ?? '') ? `Dr. ${p.lastName}` : `${p.firstName} ${p.lastName}`.trim()

// ── pattern ──────────────────────────────────────────────────────────────────

/** Does the pattern itself land on this day (exceptions aside)? */
export function occursOn(s: Pattern, date: string): boolean {
  if (s.oneOff) return date === s.startDate
  if (date < s.startDate || (s.endDate && date > s.endDate)) return false
  if (!s.daysOfWeek.includes(dayOfWeek(date))) return false
  if (s.frequency !== 'biweekly') return true
  const weeks = (ms(mondayOf(date)) - ms(mondayOf(s.biweeklyAnchor ?? s.startDate))) / (7 * DAY)
  return weeks % 2 === 0
}

/** The first day both patterns land on, or null. Opposite bi-weekly weeks never meet. */
export function firstClash(a: Pattern, b: Pattern): string | null {
  // Both repeat within 14 days, so the first 14 days they are both in force settle it.
  let d = a.startDate > b.startDate ? a.startDate : b.startDate
  for (let i = 0; i < 14; i++, d = addDays(d, 1)) if (occursOn(a, d) && occursOn(b, d)) return d
  return null
}

export function expandSchedule(s: Schedule, from: string, to: string): Occurrence[] {
  const occurrence = (date: string, e?: ScheduleException): Occurrence => {
    const o: Occurrence = {
      date, scheduleId: s.id, isOneOff: s.oneOff,
      providerId: s.providerId, providerName: s.providerName, providerCredentials: s.providerCredentials,
      facilityId: s.facilityId, facilityName: s.facilityName,
      practiceId: s.practiceId, practiceName: s.practiceName,
    }
    if (!e) return o
    const { date: originalDate, newProviderCredentials, ...rest } = e
    o.exception = {
      ...rest, originalDate,
      originalProviderId: s.providerId, originalProviderName: s.providerName,
      originalFacilityId: s.facilityId, originalFacilityName: s.facilityName,
    }
    if (e.type === 'cancelled') return o // overrides everything else
    if (e.newProviderId) {
      Object.assign(o, { providerId: e.newProviderId, providerName: e.newProviderName, providerCredentials: newProviderCredentials ?? '' })
    }
    if (e.newFacilityId) {
      Object.assign(o, { facilityId: e.newFacilityId, facilityName: e.newFacilityName })
    }
    return o
  }

  const movedTo = (e?: ScheduleException) => (e && e.type !== 'cancelled' ? e.newDate : undefined)
  const byDate = new Map(s.exceptions.map(e => [e.date, e]))
  const out: Occurrence[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (!occursOn(s, d)) continue
    const e = byDate.get(d)
    if (!movedTo(e)) out.push(occurrence(d, e)) // moved days are added below
  }
  // A moved round is shown on its new day, even when the original day is outside the range.
  for (const e of s.exceptions) {
    const day = movedTo(e)
    if (day && day >= from && day <= to && occursOn(s, e.date)) out.push(occurrence(day, e))
  }
  return sortOccurrences(out)
}

export const sortOccurrences = (list: Occurrence[]) =>
  list.sort((a, b) => a.date.localeCompare(b.date) || a.providerName.localeCompare(b.providerName) || a.facilityName.localeCompare(b.facilityName))

/** A live round already putting this provider at this facility that day, other than the one being changed. */
export function findConflict(
  list: Occurrence[],
  target: { date: string; providerId: string; facilityId: string },
  changing: { scheduleId: string; date: string },
): Occurrence | null {
  return list.find(o =>
    o.date === target.date && o.providerId === target.providerId && o.facilityId === target.facilityId &&
    o.exception?.type !== 'cancelled' &&
    !(o.scheduleId === changing.scheduleId && (o.exception?.originalDate ?? o.date) === changing.date),
  ) ?? null
}

// ── input validation ─────────────────────────────────────────────────────────

export type FieldErrors = Record<string, string>
export interface ScheduleInput extends Pattern { providerId: string; facilityId: string; practiceId: string }

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

export function parseSchedule(body: unknown): { data: ScheduleInput } | { errors: FieldErrors } {
  const b = (body ?? {}) as Record<string, unknown>
  const errors: FieldErrors = {}
  const ids = { practiceId: text(b.practiceId), facilityId: text(b.facilityId), providerId: text(b.providerId) }
  if (!ids.practiceId) errors.practiceId = 'Choose a practice'
  if (!ids.facilityId) errors.facilityId = 'Choose a facility'
  if (!ids.providerId) errors.providerId = 'Choose a provider'

  const oneOff = b.oneOff === true
  const startDate = isYmd(b.startDate) ? b.startDate : ''
  if (!startDate) errors.startDate = 'Enter a date'

  if (oneOff) {
    if (Object.keys(errors).length) return { errors }
    return { data: { ...ids, oneOff, startDate, endDate: null, frequency: 'weekly', daysOfWeek: [dayOfWeek(startDate)], biweeklyAnchor: null } }
  }

  const frequency = b.frequency === undefined ? 'weekly' : b.frequency
  if (frequency !== 'weekly' && frequency !== 'biweekly') errors.frequency = 'Choose weekly or bi-weekly'
  const days = Array.isArray(b.daysOfWeek) ? b.daysOfWeek : []
  const daysOk = days.length > 0 && days.every(d => Number.isInteger(d) && d >= 0 && d <= 6)
  if (!daysOk) errors.daysOfWeek = 'Choose at least one day'
  const endDate = b.endDate ? (isYmd(b.endDate) ? b.endDate : '') : null
  if (endDate === '') errors.endDate = 'Enter a valid end date'
  else if (endDate && startDate && endDate < startDate) errors.endDate = 'The end date is before the effective date'
  if (Object.keys(errors).length) return { errors }

  const data: ScheduleInput = {
    ...ids, oneOff, startDate, endDate: endDate as string | null,
    frequency: frequency as Frequency,
    daysOfWeek: [...new Set(days as number[])].sort(),
    biweeklyAnchor: null,
  }
  // The first matching day sets the bi-weekly rhythm (so a mid-week start does not skip a fortnight).
  let first = startDate
  for (let i = 0; i < 6 && !data.daysOfWeek.includes(dayOfWeek(first)); i++) first = addDays(first, 1)
  if (data.endDate && first > data.endDate) return { errors: { endDate: 'No rounds fall between these dates' } }
  if (data.frequency === 'biweekly') data.biweeklyAnchor = mondayOf(first)
  return { data }
}

export interface ExceptionInput {
  type: ExceptionType
  newDate: string | null
  newProviderId: string | null
  newFacilityId: string | null
  note: string | null
}

/**
 * One day's change. Cancelling overrides the rest; otherwise a new date, provider and facility
 * can be combined, with or without a note.
 */
export function parseException(body: unknown): { data: ExceptionInput } | { errors: FieldErrors } {
  const b = (body ?? {}) as Record<string, unknown>
  const note = text(b.note)
  if (note.length > 500) return { errors: { note: 'Keep the note under 500 characters' } }
  const none = { newDate: null, newProviderId: null, newFacilityId: null, note: note || null }
  if (b.cancelled === true || b.type === 'cancelled') return { data: { ...none, type: 'cancelled' } }

  if (b.newDate && !isYmd(b.newDate)) return { errors: { newDate: 'Enter a valid date' } }
  const newDate = isYmd(b.newDate) ? b.newDate : null
  const newProviderId = text(b.newProviderId) || null
  const newFacilityId = text(b.newFacilityId) || null
  const type: ExceptionType | null = newDate ? 'rescheduled' : newProviderId ? 'provider_swap' : newFacilityId ? 'relocated' : note ? 'note' : null
  if (!type) return { errors: { form: 'Choose a change or add a note' } }
  return { data: { type, newDate, newProviderId, newFacilityId, note: note || null } }
}
