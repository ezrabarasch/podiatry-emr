// Database side of facility rounds: row <-> lib/rounds shapes, and the checks that need data.

import type { Prisma, Role } from '@prisma/client'
import { prisma } from './prisma'
import {
  expandSchedule, findConflict, firstClash, fmtDay, providerLabel, sortOccurrences, toDate, toYmd,
  type ExceptionInput, type FieldErrors, type Occurrence, type Pattern, type Schedule, type ScheduleInput,
} from './rounds'

export const VIEWERS: Role[] = ['ADMIN', 'OFFICE', 'PROVIDER']
export const EDITORS: Role[] = ['ADMIN', 'OFFICE']

type Db = Prisma.TransactionClient

const person = { select: { id: true, firstName: true, lastName: true, credentials: true } } as const

export const scheduleInclude = {
  provider: person,
  facility: { select: { name: true } },
  practice: { select: { name: true } },
  exceptions: { include: { newProvider: person, newFacility: { select: { name: true } } } },
} satisfies Prisma.RoundScheduleInclude

export type ScheduleRow = Prisma.RoundScheduleGetPayload<{ include: typeof scheduleInclude }>

type PatternRow = Pick<ScheduleRow, 'frequency' | 'daysOfWeek' | 'startDate' | 'endDate' | 'biweeklyAnchor' | 'oneOff'>

export const toPattern = (r: PatternRow): Pattern => ({
  frequency: r.frequency,
  daysOfWeek: r.daysOfWeek,
  startDate: toYmd(r.startDate),
  endDate: r.endDate ? toYmd(r.endDate) : null,
  biweeklyAnchor: r.biweeklyAnchor ? toYmd(r.biweeklyAnchor) : null,
  oneOff: r.oneOff,
})

export const toSchedule = (r: ScheduleRow): Schedule => ({
  ...toPattern(r),
  id: r.id,
  providerId: r.providerId,
  providerName: providerLabel(r.provider),
  providerCredentials: r.provider.credentials ?? '',
  facilityId: r.facilityId,
  facilityName: r.facility.name,
  practiceId: r.practiceId,
  practiceName: r.practice.name,
  exceptions: r.exceptions.map(e => ({
    id: e.id,
    type: e.type,
    date: toYmd(e.date),
    newDate: e.newDate ? toYmd(e.newDate) : undefined,
    newProviderId: e.newProviderId ?? undefined,
    newProviderName: e.newProvider ? providerLabel(e.newProvider) : undefined,
    newProviderCredentials: e.newProvider?.credentials ?? undefined,
    newFacilityId: e.newFacilityId ?? undefined,
    newFacilityName: e.newFacility?.name,
    note: e.note ?? undefined,
  })),
})

/** A row for the Active schedules list. `current` = switched on and not finished. */
export function toListItem(r: ScheduleRow, today: string) {
  const p = toPattern(r)
  const lastDay = p.oneOff ? p.startDate : p.endDate
  return {
    ...p,
    id: r.id,
    providerId: r.providerId,
    providerName: `${r.provider.firstName} ${r.provider.lastName}`.trim(),
    providerSort: `${r.provider.lastName} ${r.provider.firstName}`,
    credentials: r.provider.credentials ?? '',
    facilityId: r.facilityId,
    facilityName: r.facility.name,
    practiceId: r.practiceId,
    practiceName: r.practice.name,
    active: r.active,
    current: r.active && (!lastDay || lastDay >= today),
  }
}
export type ScheduleListItem = ReturnType<typeof toListItem>

export const toData = (input: ScheduleInput) => ({
  ...input,
  startDate: toDate(input.startDate),
  endDate: input.endDate ? toDate(input.endDate) : null,
  biweeklyAnchor: input.biweeklyAnchor ? toDate(input.biweeklyAnchor) : null,
})

/** The provider and facility must be active and linked to the chosen (active) practice. */
export async function linkErrors(db: Db, i: ScheduleInput): Promise<FieldErrors | null> {
  const [practice, provider, facility] = await Promise.all([
    db.practice.findUnique({ where: { id: i.practiceId }, select: { active: true } }),
    db.providerPractice.findUnique({ where: { providerId_practiceId: { providerId: i.providerId, practiceId: i.practiceId } }, select: { provider: { select: { active: true } } } }),
    db.facilityPractice.findUnique({ where: { facilityId_practiceId: { facilityId: i.facilityId, practiceId: i.practiceId } }, select: { facility: { select: { active: true } } } }),
  ])
  const errors: FieldErrors = {}
  if (!practice?.active) errors.practiceId = 'Choose an active practice'
  if (!provider) errors.providerId = 'This provider is not linked to the selected practice'
  else if (!provider.provider.active) errors.providerId = 'This provider is inactive'
  if (!facility) errors.facilityId = 'This facility is not linked to the selected practice'
  else if (!facility.facility.active) errors.facilityId = 'This facility is inactive'
  return Object.keys(errors).length ? errors : null
}

/** No two switched-on schedules may put the same provider at the same facility on the same day. */
// ponytail: check-then-write, so two saves in the same instant could both pass; use a
// serializable transaction if that ever happens.
export async function clashError(db: Db, providerId: string, facilityId: string, pattern: Pattern, excludeId?: string): Promise<FieldErrors | null> {
  const rows = await db.roundSchedule.findMany({ where: { active: true, providerId, facilityId, id: excludeId ? { not: excludeId } : undefined } })
  for (const r of rows) {
    const day = firstClash(toPattern(r), pattern)
    if (day) return { form: `This provider is already scheduled at this facility on ${fmtDay(day, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}` }
  }
  return null
}

/** Every round in the range, one-day changes applied. */
export async function occurrencesBetween(from: string, to: string): Promise<Occurrence[]> {
  const range = { gte: toDate(from), lte: toDate(to) }
  const rows = await prisma.roundSchedule.findMany({
    where: {
      active: true,
      OR: [
        { startDate: { lte: range.lte }, OR: [{ endDate: null }, { endDate: { gte: range.gte } }] },
        { exceptions: { some: { newDate: range } } }, // moved into the range from outside it
      ],
    },
    include: scheduleInclude,
  })
  return sortOccurrences(rows.flatMap(r => expandSchedule(toSchedule(r), from, to)))
}

/** Checks a one-day change against the schedule it belongs to. */
export async function changeErrors(schedule: ScheduleRow, date: string, c: ExceptionInput): Promise<FieldErrors | null> {
  if (c.newDate === date) return { newDate: 'Choose a different day' }
  if (c.newProviderId) {
    if (c.newProviderId === schedule.providerId) return { newProviderId: 'That is already the provider' }
    const p = await prisma.provider.findUnique({ where: { id: c.newProviderId }, select: { active: true } })
    if (!p?.active) return { newProviderId: 'Choose an active provider' }
  }
  if (c.newFacilityId) {
    if (c.newFacilityId === schedule.facilityId) return { newFacilityId: 'That is already the facility' }
    const f = await prisma.facility.findUnique({ where: { id: c.newFacilityId }, select: { active: true } })
    if (!f?.active) return { newFacilityId: 'Choose an active facility' }
  }
  return null
}

/** A question to put to the user if the change would book a provider twice at one facility. */
export async function doubleBooking(schedule: ScheduleRow, date: string, c: ExceptionInput): Promise<string | null> {
  if (!c.newDate && !c.newProviderId && !c.newFacilityId) return null // cancel or note only
  const target = { date: c.newDate ?? date, providerId: c.newProviderId ?? schedule.providerId, facilityId: c.newFacilityId ?? schedule.facilityId }
  const hit = findConflict(await occurrencesBetween(target.date, target.date), target, { scheduleId: schedule.id, date })
  return hit && `${hit.providerName} already has a round at ${hit.facilityName} on ${fmtDay(target.date, { weekday: 'short', month: 'short', day: 'numeric' })}. Continue anyway?`
}

export const toChangeData = (c: ExceptionInput) => ({ ...c, newDate: c.newDate ? toDate(c.newDate) : null })
