import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fieldError } from '@/lib/api-errors'
import { addDays, isYmd, occursOn, parseSchedule, toDate, todayYmd, toYmd } from '@/lib/rounds'
import { clashError, EDITORS, linkErrors, scheduleInclude, toData, toListItem, toPattern, VIEWERS } from '@/lib/rounds-service'

type Ctx = { params: Promise<{ id: string }> }

const notFound = () => NextResponse.json({ error: 'Schedule not found' }, { status: 404 })

export async function GET(_request: Request, { params }: Ctx) {
  const { error } = await requireRole(VIEWERS)
  if (error) return error
  const row = await prisma.roundSchedule.findUnique({ where: { id: (await params).id }, include: scheduleInclude })
  return row ? NextResponse.json(toListItem(row, todayYmd())) : notFound()
}

const deactivate = (id: string) =>
  prisma.roundSchedule.update({ where: { id }, data: { active: false, endDate: toDate(todayYmd()) } })

/**
 * { active: false }  deactivate
 * { endDate }        set or clear the end date
 * a full pattern     edit the series: `startDate` is the day the new pattern takes over
 */
export async function PUT(request: Request, { params }: Ctx) {
  const { error } = await requireRole(EDITORS)
  if (error) return error
  const { id } = await params
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const old = await prisma.roundSchedule.findUnique({ where: { id }, include: { exceptions: true } })
  if (!old) return notFound()
  if (!old.active) return NextResponse.json({ error: 'This schedule is inactive' }, { status: 409 })

  if (body.active === false) {
    await deactivate(id)
    return NextResponse.json({ id })
  }

  const today = todayYmd()
  const oldPattern = toPattern(old)

  if (body.daysOfWeek === undefined && body.startDate === undefined) {
    if (!('endDate' in body)) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 })
    if (old.oneOff) return fieldError({ endDate: 'A single-day round has no end date' })
    const endDate = body.endDate || null
    if (endDate !== null && !isYmd(endDate)) return fieldError({ endDate: 'Enter a valid end date' })
    if (endDate && endDate < oldPattern.startDate) return fieldError({ endDate: 'The end date is before the start date' })
    // Moving the end later must not run into a schedule that replaced this one.
    const clash = await clashError(prisma, old.providerId, old.facilityId, { ...oldPattern, endDate }, id)
    if (clash) return fieldError(clash, 409)
    await prisma.roundSchedule.update({ where: { id }, data: { endDate: endDate ? toDate(endDate) : null } })
    return NextResponse.json({ id })
  }

  // Edit series. The old row keeps its days so past weeks still show what was planned then.
  const parsed = parseSchedule({ ...body, startDate: body.startDate || addDays(today, 1) })
  if ('errors' in parsed) return fieldError(parsed.errors)
  const input = parsed.data
  if (input.startDate < today) return fieldError({ startDate: 'Choose today or later, so past rounds stay as they were' })
  const problem = (await linkErrors(prisma, input)) ?? (await clashError(prisma, input.providerId, input.facilityId, input, id))
  if (problem) return fieldError(problem, problem.form ? 409 : 400)

  // Single-day changes from the takeover day on move to the new schedule if it still has that day.
  const later = old.exceptions.filter(e => toYmd(e.date) >= input.startDate)
  const carried = later.filter(e => occursOn(input, toYmd(e.date)))
  // A future single day, or a pattern that has not begun, is replaced outright.
  const replaced = old.oneOff ? oldPattern.startDate >= today : oldPattern.startDate >= input.startDate
  const cut = addDays(input.startDate, -1)

  const created = await prisma.$transaction(async tx => {
    if (replaced) await tx.roundSchedule.update({ where: { id }, data: { active: false } })
    else if (!old.oneOff && (!oldPattern.endDate || oldPattern.endDate > cut)) await tx.roundSchedule.update({ where: { id }, data: { endDate: toDate(cut) } })
    const next = await tx.roundSchedule.create({ data: toData(input) })
    await tx.roundException.updateMany({ where: { id: { in: carried.map(e => e.id) } }, data: { scheduleId: next.id } })
    return next
  })
  return NextResponse.json({ id: created.id, carried: carried.length, dropped: later.length - carried.length })
}

// Soft delete.
export async function DELETE(_request: Request, { params }: Ctx) {
  const { error } = await requireRole(EDITORS)
  if (error) return error
  const { id } = await params
  if (!(await prisma.roundSchedule.findUnique({ where: { id }, select: { id: true } }))) return notFound()
  await deactivate(id)
  return NextResponse.json({ id })
}
