import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fieldError } from '@/lib/api-errors'
import { parseException, toYmd } from '@/lib/rounds'
import { changeErrors, doubleBooking, EDITORS, scheduleInclude, toChangeData } from '@/lib/rounds-service'

type Ctx = { params: Promise<{ id: string }> }

const notFound = () => NextResponse.json({ error: 'Change not found' }, { status: 404 })

export async function PUT(request: Request, { params }: Ctx) {
  const { error } = await requireRole(EDITORS)
  if (error) return error
  const { id } = await params
  const existing = await prisma.roundException.findUnique({ where: { id }, include: { schedule: { include: scheduleInclude } } })
  if (!existing?.schedule.active) return notFound()
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const parsed = parseException(body)
  if ('errors' in parsed) return fieldError(parsed.errors)
  const date = toYmd(existing.date)
  const problem = await changeErrors(existing.schedule, date, parsed.data)
  if (problem) return fieldError(problem)
  const warning = body.confirm === true ? null : await doubleBooking(existing.schedule, date, parsed.data)
  if (warning) return NextResponse.json({ error: warning, conflict: true }, { status: 409 })
  await prisma.roundException.update({ where: { id }, data: toChangeData(parsed.data) })
  return NextResponse.json({ id })
}

// Removing the change restores the original round.
export async function DELETE(_request: Request, { params }: Ctx) {
  const { error } = await requireRole(EDITORS)
  if (error) return error
  const { id } = await params
  const { count } = await prisma.roundException.deleteMany({ where: { id } })
  return count ? NextResponse.json({ id }) : notFound()
}
