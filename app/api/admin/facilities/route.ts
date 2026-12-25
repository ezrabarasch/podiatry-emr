import { NextResponse } from 'next/server'
import { FacilityType, Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { parseFacilityBilling } from '@/lib/facility-billing'
import { parseContacts, parsePracticeIds, parsePreferences } from '@/lib/facility'

const trimOrNull = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)

export async function GET() {
  const { error } = await requireRole(['ADMIN'])
  if (error) return error

  const facilities = await prisma.facility.findMany({
    orderBy: { name: 'asc' },
    include: {
      practices: { include: { practice: { select: { id: true, name: true } } }, orderBy: { practice: { name: 'asc' } } },
      contacts: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
    },
  })
  return NextResponse.json(facilities)
}

export async function POST(req: Request) {
  const { error } = await requireRole(['ADMIN'])
  if (error) return error

  const b = await req.json()
  if (!b.name?.trim()) return NextResponse.json({ error: 'Name is required' }, { status: 400 })
  if (!Object.values(FacilityType).includes(b.facilityType)) {
    return NextResponse.json({ error: 'Invalid facility type' }, { status: 400 })
  }
  const practiceIds = parsePracticeIds(b.practiceIds)
  if ('error' in practiceIds) return NextResponse.json({ error: practiceIds.error }, { status: 400 })

  const billing = parseFacilityBilling(b)
  if ('error' in billing) return NextResponse.json({ error: billing.error }, { status: 400 })
  const contacts = parseContacts(b.contacts ?? [])
  if ('error' in contacts) return NextResponse.json({ error: contacts.error }, { status: 400 })
  const preferences = b.preferences === undefined ? null : parsePreferences(b.preferences)
  if (preferences && 'error' in preferences) return NextResponse.json({ error: preferences.error }, { status: 400 })

  try {
    const facility = await prisma.facility.create({
      data: {
        ...billing.data,
        name: b.name.trim(),
        facilityType: b.facilityType,
        address: trimOrNull(b.address),
        npi: trimOrNull(b.npi),
        posCode: trimOrNull(b.posCode),
        pccFacilityId: trimOrNull(b.pccFacilityId),
        active: b.active === undefined ? true : !!b.active,
        preferences: preferences?.data ?? {},
        practices: { create: practiceIds.data.map(practiceId => ({ practiceId })) },
        contacts: { create: contacts.data.map(c => ({ ...c, id: undefined })) },
      },
    })
    return NextResponse.json(facility)
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2003') {
      return NextResponse.json({ error: 'Invalid practice' }, { status: 400 })
    }
    throw e
  }
}
