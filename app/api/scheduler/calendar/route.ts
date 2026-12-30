import { NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth'
import { addDays, isYmd } from '@/lib/rounds'
import { occurrencesBetween, VIEWERS } from '@/lib/rounds-service'

export async function GET(request: Request) {
  const { error } = await requireRole(VIEWERS)
  if (error) return error
  const q = new URL(request.url).searchParams
  const from = q.get('from'), to = q.get('to')
  // The widest view is a six-week month grid.
  if (!isYmd(from) || !isYmd(to) || from > to || to > addDays(from, 100)) {
    return NextResponse.json({ error: 'Give from and to dates (YYYY-MM-DD), at most 100 days apart' }, { status: 400 })
  }
  // Filter after expanding, so a covered or relocated day follows the person or place it moved to.
  const providerId = q.get('providerId'), facilityId = q.get('facilityId')
  const items = (await occurrencesBetween(from, to))
    .filter(o => (!providerId || o.providerId === providerId) && (!facilityId || o.facilityId === facilityId))
  return NextResponse.json({ items })
}
