import { NextResponse } from 'next/server'
import { FacilityType, Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { parseFacilityBilling } from '@/lib/facility-billing'
import { parseContacts, parsePracticeIds, parsePreferences } from '@/lib/facility'

const trimOrNull = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireRole(['ADMIN'])
  if (error) return error

  const { id } = await context.params
  const facility = await prisma.facility.findUnique({
    where: { id },
    include: { practices: { select: { practiceId: true } }, contacts: { orderBy: { createdAt: 'asc' } } },
  })
  if (!facility) return NextResponse.json({ error: 'Facility not found' }, { status: 404 })
  const { practices, ...rest } = facility
  return NextResponse.json({ ...rest, practiceIds: practices.map(p => p.practiceId) })
}

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireRole(['ADMIN'])
  if (error) return error

  const { id } = await context.params
  const b = await req.json()

  const data: Prisma.FacilityUpdateInput = {}
  if (b.name !== undefined) {
    if (!b.name.trim()) return NextResponse.json({ error: 'Name is required' }, { status: 400 })
    data.name = b.name.trim()
  }
  if (b.facilityType !== undefined) {
    if (!Object.values(FacilityType).includes(b.facilityType)) {
      return NextResponse.json({ error: 'Invalid facility type' }, { status: 400 })
    }
    data.facilityType = b.facilityType
  }
  if (b.practiceIds !== undefined) {
    const ids = parsePracticeIds(b.practiceIds)
    if ('error' in ids) return NextResponse.json({ error: ids.error }, { status: 400 })
    // Delete removed links, insert added ones; untouched links keep their row.
    data.practices = {
      deleteMany: { practiceId: { notIn: ids.data } },
      createMany: { data: ids.data.map(practiceId => ({ practiceId })), skipDuplicates: true },
    }
  }
  if (b.contacts !== undefined) {
    const contacts = parseContacts(b.contacts)
    if ('error' in contacts) return NextResponse.json({ error: contacts.error }, { status: 400 })
    data.contacts = {
      deleteMany: { id: { notIn: contacts.data.flatMap(c => (c.id ? [c.id] : [])) } },
      update: contacts.data.filter(c => c.id).map(({ id: contactId, ...c }) => ({ where: { id: contactId }, data: c })),
      create: contacts.data.filter(c => !c.id).map(c => ({ ...c, id: undefined })),
    }
  }
  if (b.preferences !== undefined) {
    const preferences = parsePreferences(b.preferences)
    if ('error' in preferences) return NextResponse.json({ error: preferences.error }, { status: 400 })
    data.preferences = preferences.data
  }
  if (b.address !== undefined) data.address = trimOrNull(b.address)
  if (b.npi !== undefined) data.npi = trimOrNull(b.npi)
  if (b.posCode !== undefined) data.posCode = trimOrNull(b.posCode)
  // pccFacilityId is read-only after creation (it links PCC patients to this facility).
  const billing = parseFacilityBilling(b)
  if ('error' in billing) return NextResponse.json({ error: billing.error }, { status: 400 })
  Object.assign(data, billing.data)
  if (b.active !== undefined) data.active = !!b.active

  try {
    const facility = await prisma.facility.update({ where: { id }, data })
    return NextResponse.json(facility)
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === 'P2025') return NextResponse.json({ error: 'Facility or contact not found' }, { status: 404 })
      if (e.code === 'P2003') return NextResponse.json({ error: 'Invalid practice' }, { status: 400 })
    }
    throw e
  }
}
