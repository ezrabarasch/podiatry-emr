import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { parsePayerMapping, type PayerMappingData } from '@/lib/payer-map'

async function update(id: string, data: Partial<PayerMappingData>) {
  try {
    return NextResponse.json(await prisma.stediPayerMap.update({ where: { id }, data }))
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === 'P2025') return NextResponse.json({ error: 'Mapping not found' }, { status: 404 })
      if (e.code === 'P2002') return NextResponse.json({ error: 'That payer name is already in the list.' }, { status: 409 })
    }
    throw e
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await requireRole(['ADMIN'])
  if (error) return error
  const parsed = parsePayerMapping(await request.json().catch(() => null), true)
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })
  return update((await params).id, parsed.data)
}

// Soft delete: the row stays, switched off.
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await requireRole(['ADMIN'])
  if (error) return error
  return update((await params).id, { active: false })
}
