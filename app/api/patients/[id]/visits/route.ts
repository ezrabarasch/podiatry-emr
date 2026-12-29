import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { serviceTypesOf } from '@/lib/facility'
import { getSessionUser, requireRole } from '@/lib/auth'
import { pageParams } from '@/lib/pagination'
import { enqueueEligibility } from '@/lib/stedi'

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await getSessionUser())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await context.params
  const { page, limit, skip, take } = pageParams(new URL(req.url).searchParams)

  const [visits, total] = await Promise.all([
    prisma.visit.findMany({
      where: { patientId: id },
      include: {
        provider: {
          select: { firstName: true, lastName: true, credentials: true }
        },
        note: { select: { cptCodes: true } },
      },
      orderBy: { visitDate: 'desc' },
      skip,
      take,
    }),
    prisma.visit.count({ where: { patientId: id } }),
  ])

  return NextResponse.json({ visits, total, page, limit })
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireRole(['PROVIDER', 'ADMIN'])
  if (error) return error

  // The visit's rendering provider is the logged-in user's own provider record.
  const provider = await prisma.provider.findUnique({ where: { userId: user.id }, select: { id: true, active: true } })
  if (!provider?.active) {
    return NextResponse.json({ error: provider ? 'Your provider record is inactive' : 'No provider record linked to your account' }, { status: 403 })
  }

  const { id } = await context.params
  const b = await req.json().catch(() => ({}))
  const careflowType = typeof b.careflowType === 'string' ? b.careflowType : ''

  const patient = await prisma.patient.findUnique({
    where: { id },
    include: { facility: { include: { practices: { include: { practice: { include: { serviceTypes: true } } } } } }, },
  })

  if (!patient) return NextResponse.json({ error: 'Patient not found' }, { status: 404 })

  const allowed = serviceTypesOf(patient.facility.practices)
  if (allowed.length === 0) {
    return NextResponse.json({ error: "No service type available for this patient's practice" }, { status: 400 })
  }
  if (!careflowType || !allowed.includes(careflowType as (typeof allowed)[number])) {
    return NextResponse.json({ error: 'Invalid or unavailable service type' }, { status: 400 })
  }

  const visit = await prisma.visit.create({
    data: {
      patientId: patient.id,
      providerId: provider.id,
      visitDate: new Date(),
      visitType: null,
      facilityType: patient.facilityType,
      careflowType: careflowType as (typeof allowed)[number],
      status: 'draft',
    },
  })

  // Fire-and-forget: a failed enqueue must never fail visit creation.
  await enqueueEligibility(prisma, patient.id, visit.id).catch(e => console.error('eligibility enqueue failed', e))

  return NextResponse.json(visit)
}
