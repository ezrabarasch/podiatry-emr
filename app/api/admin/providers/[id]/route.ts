import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { Prisma, Role } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { parseProviderFields, providerWriteError, trimOrNull } from '@/lib/provider'

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireRole(['ADMIN'])
  if (error) return error

  const { id } = await context.params
  const provider = await prisma.provider.findUnique({
    where: { id },
    include: {
      user: { select: { username: true, role: true } }, // never the password hash
      insuranceIds: { orderBy: [{ createdAt: 'asc' }, { payerName: 'asc' }] },
      practices: { include: { practice: { select: { id: true, name: true } } } },
    },
  })
  if (!provider) return NextResponse.json({ error: 'Provider not found' }, { status: 404 })

  const { practices, user, ...rest } = provider
  return NextResponse.json({
    ...rest,
    username: user?.username ?? '',
    loginRole: user?.role ?? null,
    practices: practices.map(pp => pp.practice),
  })
}

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireRole(['ADMIN'])
  if (error) return error

  const { id } = await context.params

  const existing = await prisma.provider.findUnique({
    where: { id },
    select: { user: { select: { id: true, role: true } } },
  })
  if (!existing) return NextResponse.json({ error: 'Provider not found' }, { status: 404 })

  const b = await req.json()
  const parsed = parseProviderFields(b)
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const { data, insuranceIds, practiceIds } = parsed

  // The linked login follows the provider. role is never touched here.
  const login: Prisma.UserUpdateInput = {
    firstName: data.firstName,
    lastName: data.lastName,
    email: data.email,
    credentials: data.credentials,
  }
  if (b.username !== undefined) {
    const username = trimOrNull(b.username)
    if (!username) return NextResponse.json({ error: 'Username is required' }, { status: 400 })
    login.username = username
  }
  if (b.password) login.password = await bcrypt.hash(b.password, 12)
  // An ADMIN who is also a provider keeps their login when the provider is deactivated.
  if (existing.user?.role === Role.PROVIDER) login.active = data.active

  try {
    await prisma.$transaction(async tx => {
      await tx.provider.update({
        where: { id },
        data: {
          ...data,
          // ponytail: rows are replaced on each save (nothing references them), so createdAt means "last saved".
          ...(insuranceIds ? { insuranceIds: { deleteMany: {}, create: insuranceIds } } : {}),
        },
      })
      if (existing.user) await tx.user.update({ where: { id: existing.user.id }, data: login })

      if (practiceIds) {
        await tx.providerPractice.deleteMany({ where: { providerId: id, practiceId: { notIn: practiceIds } } })
        await tx.providerPractice.createMany({
          data: practiceIds.map(practiceId => ({ providerId: id, practiceId })),
          skipDuplicates: true,
        })
      }
    })
    return NextResponse.json({ ok: true })
  } catch (e) {
    const { error: message, status } = providerWriteError(e)
    return NextResponse.json({ error: message }, { status })
  }
}
