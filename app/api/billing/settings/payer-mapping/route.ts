import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { parsePayerMapping, type PayerMappingData } from '@/lib/payer-map'

export async function GET() {
  const { error } = await requireRole(['ADMIN'])
  if (error) return error
  const items = await prisma.stediPayerMap.findMany({ orderBy: { displayName: 'asc' } })
  return NextResponse.json({ items })
}

export async function POST(request: Request) {
  const { error } = await requireRole(['ADMIN'])
  if (error) return error
  const parsed = parsePayerMapping(await request.json().catch(() => null))
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })
  try {
    return NextResponse.json(await prisma.stediPayerMap.create({ data: parsed.data as PayerMappingData }), { status: 201 })
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return NextResponse.json({ error: 'That payer name is already in the list. Edit it, or switch it back on.' }, { status: 409 })
    }
    throw e
  }
}
