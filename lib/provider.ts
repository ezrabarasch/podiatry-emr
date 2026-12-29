// Server-side parsing for the Providers API: one provider row, plus its login.
import { Prisma } from '@prisma/client'
import { parseInsuranceIds, parseTaxonomy, type PayerRow } from './practice'

export const trimOrNull = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)

/** Provider columns present in the request body (absent keys are left alone). */
export function parseProviderFields(b: Record<string, unknown>) {
  const data: {
    firstName?: string; lastName?: string; credentials?: string | null; npi?: string | null
    licenseNumber?: string | null; specialty?: string | null; taxonomyCode?: string | null
    address?: string | null; phone?: string | null; email?: string | null; active?: boolean
  } = {}
  for (const k of ['firstName', 'lastName'] as const) {
    if (b[k] === undefined) continue
    const v = trimOrNull(b[k])
    if (!v) return { error: 'First and last name are required' }
    data[k] = v
  }
  for (const k of ['credentials', 'npi', 'licenseNumber', 'specialty', 'address', 'phone', 'email'] as const) {
    if (b[k] !== undefined) data[k] = trimOrNull(b[k])
  }
  if (b.active !== undefined) data.active = !!b.active
  if (b.taxonomyCode !== undefined) {
    const taxonomy = parseTaxonomy(b.taxonomyCode)
    if (taxonomy.error) return { error: taxonomy.error }
    data.taxonomyCode = taxonomy.code
  }
  let insuranceIds: PayerRow<'insuranceId'>[] | undefined
  if (b.insuranceIds !== undefined) {
    const parsed = parseInsuranceIds(b.insuranceIds)
    if ('error' in parsed) return { error: parsed.error }
    insuranceIds = parsed.data
  }
  const practiceIds = b.practiceIds === undefined ? undefined
    : (Array.isArray(b.practiceIds) ? [...new Set(b.practiceIds as string[])] : [])
  return { data, insuranceIds, practiceIds }
}

/** The response for a failed write, or rethrow. */
export function providerWriteError(e: unknown): { error: string; status: number } {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === 'P2002') {
      const npi = String(e.meta?.target).includes('npi')
      return { error: npi ? 'Another provider already has that NPI' : 'Username already taken', status: 409 }
    }
    if (e.code === 'P2003') return { error: 'Invalid practice', status: 400 }
    if (e.code === 'P2025') return { error: 'Provider not found', status: 404 }
  }
  throw e
}
