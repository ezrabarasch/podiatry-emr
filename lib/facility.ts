// Pure facility rules (no DB), shared by the admin form, the API routes and the selftest.

export const CONTACT_TYPES = [
  { value: 'ADMIN', label: 'Admin' },
  { value: 'DON', label: 'DON' },
  { value: 'UNIT_MANAGER', label: 'Unit Manager' },
] as const

export interface ContactInput {
  id?: string
  contactType: string
  firstName: string
  lastName: string
  email: string | null
  phone: string | null
  extension: string | null
  isPrimary: boolean
}

export const ZIP_PLUS4 = /^\d{5}(-\d{4})?$/

/** Input mask: digits only, hyphen inserted after the fifth (a typed hyphen there is kept). */
export function formatZip(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 9)
  if (d.length > 5) return `${d.slice(0, 5)}-${d.slice(5)}`
  return d.length === 5 && v.includes('-') ? `${d}-` : d
}

export const DEFAULT_CLAIM_DELAY_DAYS = 2

export function claimDelayDays(preferences: unknown): number {
  const v = (preferences as { claimGenerationDelayDays?: unknown } | null)?.claimGenerationDelayDays
  return typeof v === 'number' ? v : DEFAULT_CLAIM_DELAY_DAYS
}

export function parsePreferences(v: unknown): { data: { claimGenerationDelayDays: number } } | { error: string } {
  const days = (v as { claimGenerationDelayDays?: unknown } | null)?.claimGenerationDelayDays
  if (typeof days !== 'number' || !Number.isInteger(days) || days < 0 || days > 30) {
    return { error: 'Claim delay must be a whole number of days from 0 to 30' }
  }
  return { data: { claimGenerationDelayDays: days } }
}

export function parsePracticeIds(v: unknown): { data: string[] } | { error: string } {
  const ids = Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && !!x.trim()))] : []
  return ids.length ? { data: ids } : { error: 'At least one practice is required' }
}

export function parseContacts(v: unknown): { data: ContactInput[] } | { error: string } {
  if (!Array.isArray(v)) return { error: 'Contacts must be a list' }
  const data: ContactInput[] = []
  for (const [i, raw] of v.entries()) {
    const o = (raw ?? {}) as Record<string, unknown>
    const s = (k: string) => (typeof o[k] === 'string' ? (o[k] as string).trim() : '')
    const contactType = s('contactType')
    if (!CONTACT_TYPES.some(t => t.value === contactType)) return { error: `Contact ${i + 1}: choose a contact type` }
    if (!s('firstName') && !s('lastName') && !s('email') && !s('phone')) return { error: `Contact ${i + 1}: enter a name, email or phone, or remove the row` }
    if (s('email') && !s('email').includes('@')) return { error: `Contact ${i + 1}: email looks invalid` }
    data.push({
      id: s('id') || undefined,
      contactType,
      firstName: s('firstName'),
      lastName: s('lastName'),
      email: s('email') || null,
      phone: s('phone') || null,
      extension: s('extension') || null,
      isPrimary: o.isPrimary === true,
    })
  }
  return { data }
}

/** Visit service types a patient can use: the union across all of the facility's practices. */
export function serviceTypesOf<T>(links: { practice: { serviceTypes: { careflowType: T }[] } }[]): T[] {
  return [...new Set(links.flatMap(l => l.practice.serviceTypes.map(s => s.careflowType)))]
}
