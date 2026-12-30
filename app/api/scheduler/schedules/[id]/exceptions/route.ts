import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fieldError } from '@/lib/api-errors'
import { isYmd, occursOn, parseException, toDate } from '@/lib/rounds'
import { changeErrors, doubleBooking, EDITORS, scheduleInclude, toChangeData, toPattern } from '@/lib/rounds-service'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await requireRole(EDITORS)
  if (error) return error
  const schedule = await prisma.roundSchedule.findUnique({ where: { id: (await params).id }, include: scheduleInclude })
  if (!schedule?.active) return NextResponse.json({ error: 'Schedule not found' }, { status: 404 })

  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const pattern = toPattern(schedule)
  const date = body.date
  if (!isYmd(date) || !occursOn(pattern, date)) return fieldError({ date: 'These rounds do not happen on that day' })
  const parsed = parseException(body)
  if ('errors' in parsed) return fieldError(parsed.errors)
  const problem = await changeErrors(schedule, date, parsed.data)
  if (problem) return fieldError(problem)
  const warning = body.confirm === true ? null : await doubleBooking(schedule, date, parsed.data)
  if (warning) return NextResponse.json({ error: warning, conflict: true }, { status: 409 })

  try {
    const created = await prisma.roundException.create({ data: { ...toChangeData(parsed.data), scheduleId: schedule.id, date: toDate(date) } })
    return NextResponse.json({ id: created.id }, { status: 201 })
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return NextResponse.json({ error: 'That day already has a change. Edit or undo it.' }, { status: 409 })
    }
    throw e
  }
}
