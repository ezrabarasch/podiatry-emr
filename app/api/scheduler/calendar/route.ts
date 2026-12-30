import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { addDays, expandSchedule, isYmd, sortOccurrences, toDate } from '@/lib/rounds'
import { scheduleInclude, toSchedule, VIEWERS } from '@/lib/rounds-service'

export async function GET(request: Request) {
  const { error } = await requireRole(VIEWERS)
  if (error) return error
  const q = new URL(request.url).searchParams
  const from = q.get('from'), to = q.get('to')
  // The widest view is a six-week month grid.
  if (!isYmd(from) || !isYmd(to) || from > to || to > addDays(from, 100)) {
    return NextResponse.json({ error: 'Give from and to dates (YYYY-MM-DD), at most 100 days apart' }, { status: 400 })
  }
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
  // Filter after expanding, so a covered or relocated day follows the person or place it moved to.
  const providerId = q.get('providerId'), facilityId = q.get('facilityId')
  const items = rows.flatMap(r => expandSchedule(toSchedule(r), from, to))
    .filter(o => (!providerId || o.providerId === providerId) && (!facilityId || o.facilityId === facilityId))
  return NextResponse.json({ items: sortOccurrences(items) })
}
