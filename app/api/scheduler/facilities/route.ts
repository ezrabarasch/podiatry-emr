import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { VIEWERS } from '@/lib/rounds-service'

export async function GET(request: Request) {
  const { error } = await requireRole(VIEWERS)
  if (error) return error
  const practiceId = new URL(request.url).searchParams.get('practiceId')
  const items = await prisma.facility.findMany({
    where: practiceId ? { practices: { some: { practiceId } } } : undefined,
    select: { id: true, name: true, active: true },
    orderBy: { name: 'asc' },
  })
  return NextResponse.json({ items })
}
