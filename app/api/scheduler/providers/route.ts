import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { VIEWERS } from '@/lib/rounds-service'

export async function GET(request: Request) {
  const { error } = await requireRole(VIEWERS)
  if (error) return error
  const practiceId = new URL(request.url).searchParams.get('practiceId')
  const items = await prisma.provider.findMany({
    where: practiceId ? { practices: { some: { practiceId } } } : undefined,
    select: { id: true, firstName: true, lastName: true, credentials: true, active: true, createdAt: true },
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
  })
  return NextResponse.json({ items })
}
