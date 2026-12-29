import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { Role } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { parseProviderFields, providerWriteError, trimOrNull } from '@/lib/provider'

export async function GET() {
  const { error } = await requireRole(['ADMIN'])
  if (error) return error

  const providers = await prisma.provider.findMany({
    select: {
      id: true, firstName: true, lastName: true, credentials: true, npi: true, specialty: true, active: true,
      _count: { select: { practices: true } },
    },
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
  })

  return NextResponse.json(
    providers.map(({ _count, ...p }) => ({ ...p, practiceCount: _count.practices }))
  )
}

// Creates the provider and its PROVIDER login together (one nested write, so atomic).
export async function POST(req: Request) {
  const { error } = await requireRole(['ADMIN'])
  if (error) return error

  const b = await req.json()
  const username = trimOrNull(b.username)
  if (!username || !trimOrNull(b.firstName) || !trimOrNull(b.lastName) || !b.password) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }
  const parsed = parseProviderFields(b)
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const { data, insuranceIds = [], practiceIds = [] } = parsed
  const firstName = data.firstName!
  const lastName = data.lastName!

  try {
    const provider = await prisma.provider.create({
      data: {
        ...data,
        firstName,
        lastName,
        user: {
          create: {
            username,
            password: await bcrypt.hash(b.password, 12),
            role: Role.PROVIDER,
            firstName,
            lastName,
            email: data.email,
            credentials: data.credentials, // copy: the sidebar reads it from the login
            active: data.active,
          },
        },
        insuranceIds: { create: insuranceIds },
        practices: { create: practiceIds.map(practiceId => ({ practice: { connect: { id: practiceId } } })) },
      },
      select: { id: true, userId: true },
    })
    return NextResponse.json(provider)
  } catch (e) {
    const { error: message, status } = providerWriteError(e)
    return NextResponse.json({ error: message }, { status })
  }
}
