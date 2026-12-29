// Pure practice rules (no DB), shared by the admin form, the API routes, the claim scrub and the selftest.

import { ZIP_PLUS4, formatZip } from './facility'

export const US_STATES = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY AS GU MP PR VI'.split(' ')

/** Input mask: digits only, hyphen inserted after the second. */
export function formatTin(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 9)
  return d.length > 2 ? `${d.slice(0, 2)}-${d.slice(2)}` : d
}

/** 10 digits passing the NPI check digit: Luhn with the 80840 card prefix, which always adds 24. */
export function isValidNpi(npi: string): boolean {
  if (!/^\d{10}$/.test(npi)) return false
  const sum = [...npi].reverse().reduce((s, c, i) => {
    const d = Number(c) * (i % 2 ? 2 : 1)
    return s + (d > 9 ? d - 9 : d)
  }, 24)
  return sum % 10 === 0
}

const required = (label: string) => (v: string) => (v ? null : `${label} is required`)

const RULES = {
  tin: (v: string) => (/^\d{2}-\d{7}$/.test(v) ? null : v ? 'TIN must be XX-XXXXXXX' : 'TIN is required'),
  groupNpi: (v: string) =>
    isValidNpi(v) ? null : !v ? 'Group NPI is required' : /^\d{10}$/.test(v) ? 'Not a valid NPI: the check digit does not match' : 'Group NPI must be 10 digits',
  addressLine1: required('Address Line 1'),
  addressLine2: () => null,
  city: required('City'),
  state: (v: string) => (US_STATES.includes(v) ? null : 'Choose a state'),
  zip: (v: string) => (ZIP_PLUS4.test(v) ? null : v ? 'Use 12345 or 12345-6789' : 'Zip+4 is required'),
  taxonomyCode: (v: string) => (!v || /^[A-Z0-9]{10}$/.test(v) ? null : 'Taxonomy code is 10 letters and digits'),
}
export type PracticeField = keyof typeof RULES

/** Normalize and validate. partial (PUT) checks only the keys present in the body. */
export function parsePracticeFields(b: object, partial: boolean) {
  const body = b as Record<string, unknown>
  const data: Partial<Record<PracticeField, string | null>> = {}
  const errors: Partial<Record<PracticeField, string>> = {}
  for (const f of Object.keys(RULES) as PracticeField[]) {
    if (partial && body[f] === undefined) continue
    let v = typeof body[f] === 'string' ? (body[f] as string).trim() : ''
    if (f === 'tin' && /^\d{9}$/.test(v)) v = formatTin(v)
    if (f === 'zip' && /^\d{9}$/.test(v)) v = formatZip(v)
    if (f === 'state' || f === 'taxonomyCode') v = v.toUpperCase()
    const error = RULES[f](v)
    if (error) errors[f] = error
    data[f] = v || null
  }
  return { data, errors }
}

/** Optional on a provider; same shape rule as the practice's group taxonomy. */
export function parseTaxonomy(v: unknown) {
  const code = typeof v === 'string' ? v.trim().toUpperCase() : ''
  return { code: code || null, error: RULES.taxonomyCode(code) }
}

export type PayerRow<K extends string> = { payerName: string; payerId: string | null } & Record<K, string>

/** Rows of "this payer knows us as this ID": payer name and ID required, one row per payer. */
function parsePayerRows<K extends string>(v: unknown, idKey: K, idLabel: string): { data: PayerRow<K>[] } | { error: string } {
  if (!Array.isArray(v)) return { error: `Insurance ${idLabel}s must be a list` }
  const data: PayerRow<K>[] = []
  const seen = new Set<string>()
  for (const [i, raw] of v.entries()) {
    const o = (raw ?? {}) as Record<string, unknown>
    const s = (k: string) => (typeof o[k] === 'string' ? (o[k] as string).trim() : '')
    const payerName = s('payerName')
    const payerId = s('payerId').toUpperCase() || null
    const id = s(idKey)
    if (!payerName) return { error: `Insurance row ${i + 1}: enter the payer name` }
    if (!id) return { error: `Insurance row ${i + 1}: enter the ${idLabel}` }
    const key = payerId ? `id:${payerId}` : `name:${payerName.toLowerCase()}`
    if (seen.has(key)) return { error: `Insurance row ${i + 1}: that payer is already listed` }
    seen.add(key)
    data.push({ payerName, payerId, [idKey]: id } as PayerRow<K>)
  }
  return { data }
}

export const parseInsuranceGroupIds = (v: unknown) => parsePayerRows(v, 'groupId', 'group ID')
export const parseInsuranceIds = (v: unknown) => parsePayerRows(v, 'insuranceId', 'insurance ID')
