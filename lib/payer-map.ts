// Payer name -> Stedi payer ID rows (pure; no DB). etl/stedi/payers.py normalizes names the same way.

export const PAYER_TYPES = ['Medicare', 'Medicaid', 'Commercial', 'Other'] as const

/** What a coverage's payer name is matched on: case and extra spaces don't matter. */
export const payerKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ')

export interface PayerMappingData { labelKey: string; displayName: string; stediPayerId: string; payerType: string | null; active: boolean }

/** Validates a create body, or with `partial` only the fields an update sends. */
export function parsePayerMapping(body: unknown, partial = false): { data: Partial<PayerMappingData> } | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>
  const data: Partial<PayerMappingData> = {}
  const str = (k: string) => (typeof b[k] === 'string' ? (b[k] as string).trim() : '')

  if (!partial || b.payerName !== undefined) {
    const name = str('payerName').replace(/\s+/g, ' ')
    if (!name) return { error: 'Enter the payer name' }
    data.displayName = name
    data.labelKey = payerKey(name)
  }
  if (!partial || b.stediPayerId !== undefined) {
    const id = str('stediPayerId').toUpperCase()
    if (!id) return { error: 'Enter the Stedi payer ID' }
    if (/\s/.test(id)) return { error: 'A Stedi payer ID has no spaces' }
    data.stediPayerId = id
  }
  if (b.payerType !== undefined) {
    const type = str('payerType')
    if (type && !(PAYER_TYPES as readonly string[]).includes(type)) return { error: `Type must be one of ${PAYER_TYPES.join(', ')}` }
    data.payerType = type || null
  }
  if (b.active !== undefined) {
    if (typeof b.active !== 'boolean') return { error: 'Active must be true or false' }
    data.active = b.active
  }
  return { data }
}
