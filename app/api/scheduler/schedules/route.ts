import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fieldError } from '@/lib/api-errors'
import { parseSchedule, todayYmd } from '@/lib/rounds'
import { clashError, EDITORS, linkErrors, scheduleInclude, toData, toListItem, VIEWERS } from '@/lib/rounds-service'

/** Current schedules; ?includeInactive=1 adds ended and deactivated ones. */
export async function GET(request: Request) {
  const { error } = await requireRole(VIEWERS)
  if (error) return error
  const q = new URL(request.url).searchParams
  const all = q.get('includeInactive') === '1'
  const rows = await prisma.roundSchedule.findMany({
    where: {
      providerId: q.get('providerId') || undefined,
      facilityId: q.get('facilityId') || undefined,
      practiceId: q.get('practiceId') || undefined,
      active: all ? undefined : true,
    },
    include: scheduleInclude,
  })
  const today = todayYmd()
  const items = rows.map(r => toListItem(r, today))
    .filter(s => all || s.current)
    .sort((a, b) => Number(b.current) - Number(a.current) || a.providerSort.localeCompare(b.providerSort) || a.facilityName.localeCompare(b.facilityName) || a.startDate.localeCompare(b.startDate))
  return NextResponse.json({ items })
}

export async function POST(request: Request) {
  const { error } = await requireRole(EDITORS)
  if (error) return error
  const parsed = parseSchedule(await request.json().catch(() => null))
  if ('errors' in parsed) return fieldError(parsed.errors)
  const input = parsed.data
  const problem = (await linkErrors(prisma, input)) ?? (await clashError(prisma, input.providerId, input.facilityId, input))
  if (problem) return fieldError(problem, problem.form ? 409 : 400)
  const created = await prisma.roundSchedule.create({ data: toData(input) })
  return NextResponse.json({ id: created.id }, { status: 201 })
}
