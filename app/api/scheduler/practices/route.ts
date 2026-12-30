import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { VIEWERS } from '@/lib/rounds-service'

export async function GET() {
  const { error } = await requireRole(VIEWERS)
  if (error) return error
  const items = await prisma.practice.findMany({ select: { id: true, name: true, active: true }, orderBy: { name: 'asc' } })
  return NextResponse.json({ items })
}
