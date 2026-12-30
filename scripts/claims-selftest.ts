// Self-test for the pure claims logic (no DB, no network).
// Run: TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only scripts/claims-selftest.ts
import assert from 'node:assert/strict'
import { parsePayerMapping, payerKey } from '../lib/payer-map'
import { createHmac } from 'node:crypto'
import { claimDelayDays, formatZip, parseContacts, parsePracticeIds, parsePreferences, serviceTypesOf, ZIP_PLUS4 } from '../lib/facility'
import { parseFacilityBilling } from '../lib/facility-billing'
import { pickBillingPractice, buildClaim, deriveModifiers, effectivePos, generatePatientControlNumberFrom, parseAddress, scrubClaim, ymdInTz, type ClaimContext } from '../lib/claims'
import { formatTin, isValidNpi, parseInsuranceGroupIds, parseInsuranceIds, parsePracticeFields, parseTaxonomy } from '../lib/practice'
import { normalizeFee, parseFeeCsv } from '../lib/fee-schedule'
import { computeEraOutcome, outcomeOf, parse277Report, parseEraReport, parseX12Statuses, verifyStediSignature } from '../lib/claims-stedi'

const base = (): ClaimContext => ({
  visit: {
    id: 'v1',
    visitDate: new Date('2026-11-19T03:00:00Z'), // 10pm on Nov 18 in New York
    note: {
      cptCodes: [{ code: '99308', description: 'Subsequent NF care', qualifier: null }, { code: '11721', description: 'Debridement of nails, 6+', qualifier: 'class_b' }],
      diagnoses: [{ icd10: 'L60.0', description: 'Ingrowing nail' }, { icd10: 'I10', description: 'Hypertension' }, { icd10: 'L84', description: 'Corns' }],
    },
  },
  patient: { firstName: 'Tennille', lastName: 'Vallejo', dob: new Date('1933-11-04T00:00:00Z'), gender: 'Female' },
  coverage: { payerName: 'Medicare', payerType: 'MEDICARE', memberId: '1EG4TE5MK73', groupId: null },
  provider: { firstName: 'Richard', lastName: 'See', credentials: 'DPM', npi: '1234567893', phone: '555-111-2222' },
  facility: { name: 'Facility 12', facilityType: 'SNF', address: '100 Main St, Miami, FL 33101', npi: null, posCode: null },
  practice: { name: 'DPM TEST', tin: '12-3456789', groupNpi: '1999999984', address: '200 Ocean Dr, Miami Beach, FL 33139-1234', phone: '(555) 333-4444' },
  fees: { '99308': 125, '11721': 95 },
  payerId: 'CMS',
  patientControlNumber: 'QMD-2026-0001',
  now: new Date('2026-11-19T15:00:00Z'),
})

// ── helpers ──
assert.deepEqual(parseAddress('100 Main St, Miami, FL 33101'), { address1: '100 Main St', city: 'Miami', state: 'FL', postalCode: '33101' })
assert.deepEqual(parseAddress('1 A St, Ste 4, Miami, fl 33101-1234'), { address1: '1 A St, Ste 4', city: 'Miami', state: 'FL', postalCode: '331011234' })
assert.equal(parseAddress('Miami FL'), null)
assert.equal(parseAddress(null), null)
assert.equal(ymdInTz(new Date('2026-11-19T03:00:00Z')), '2026-11-18') // DOS is the New York date
assert.equal(generatePatientControlNumberFrom(7, new Date('2026-11-19T15:00:00Z')), 'QMD-2026-0007')
assert.ok(generatePatientControlNumberFrom(123456, new Date()).length <= 20)
assert.deepEqual(deriveModifiers('99308', null, true), ['25'])
assert.deepEqual(deriveModifiers('99308', null, false), [])
assert.deepEqual(deriveModifiers('11721', 'class_b', true), ['Q8'])
assert.deepEqual(deriveModifiers('11055', 'class_c', true), ['Q9'])
assert.equal(effectivePos({ ...base().facility, posCode: '13' }), '13')
assert.equal(effectivePos(base().facility), '31')
assert.equal(effectivePos({ ...base().facility, facilityType: 'OTHER' }), null)

// ── payload ──
const d = buildClaim(base())
const p = d.payload as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
assert.equal(p.usageIndicator, 'P')
assert.equal(p.tradingPartnerServiceId, 'CMS')
assert.equal(p.claimInformation.patientControlNumber, 'QMD-2026-0001')
assert.equal(p.claimInformation.claimChargeAmount, '220.00')
assert.equal(p.claimInformation.claimFilingCode, 'MB')
assert.equal(p.claimInformation.placeOfServiceCode, '31')
assert.deepEqual(p.claimInformation.healthCareCodeInformation, [
  { diagnosisTypeCode: 'ABK', diagnosisCode: 'L600' }, { diagnosisTypeCode: 'ABF', diagnosisCode: 'I10' }, { diagnosisTypeCode: 'ABF', diagnosisCode: 'L84' },
])
const lines = p.claimInformation.serviceLines
assert.equal(lines.length, 2)
assert.equal(lines[0].serviceDate, '20261118')
assert.deepEqual(lines[0].professionalService.procedureModifiers, ['25'])
assert.deepEqual(lines[1].professionalService.procedureModifiers, ['Q8'])
assert.deepEqual(lines[0].professionalService.compositeDiagnosisCodePointers.diagnosisCodePointers, ['1', '2', '3'])
assert.equal(lines[0].providerControlNumber, 'QMD-2026-0001-L1')
assert.equal(lines[0].renderingProvider.npi, '1234567893')
assert.equal(p.billing.npi, '1999999984')
assert.equal(p.billing.employerId, '123456789')
assert.equal(p.billing.taxonomyCode, '213E00000X')
assert.equal(p.billing.address.postalCode, '331391234')
assert.equal(p.subscriber.dateOfBirth, '19331104')
assert.equal(p.subscriber.gender, 'F')
assert.equal(p.subscriber.address.city, 'Miami') // no patient address -> facility fallback
// patient address wins; facility structured address beats the legacy string
{
  const c = base()
  c.patient.addr = { addressLine1: '9 Elm Ave', addressLine2: 'Apt 2', city: 'Tampa', state: 'fl', zipCode: '33602-1234' }
  c.facility.addr = { addressLine1: '1 Care Way', city: 'Orlando', state: 'FL', zipCode: '32801' }
  const q = buildClaim(c).payload as any
  assert.deepEqual(q.subscriber.address, { address1: '9 Elm Ave', address2: 'Apt 2', city: 'Tampa', state: 'FL', postalCode: '336021234' })
  assert.equal(q.claimInformation.serviceFacilityLocation.address.city, 'Orlando')
  c.patient.addr = { addressLine1: '9 Elm Ave', city: 'Tampa', state: 'Florida', zipCode: '336' } // incomplete -> fallback
  assert.equal((buildClaim(c).payload as any).subscriber.address.city, 'Orlando')
  c.facility.addr = { addressLine1: '1 Care Way' }; c.facility.address = null // incomplete + no legacy
  assert.ok(scrubClaim(c).errors.some(e => /Facility address/.test(e)))
}
assert.equal(JSON.stringify(p).includes('null'), false) // no nulls/holes in what we send
assert.deepEqual(d.diagnoses.map(x => [x.pointer, x.icd10, x.rank]), [['A', 'L60.0', 'Primary'], ['B', 'I10', 'Secondary'], ['C', 'L84', 'Diagnosis #3']])
assert.equal(d.totalCharges, 220)

// ── scrub ──
assert.deepEqual(scrubClaim(base()), { pass: true, errors: [] })
const fails = (mut: (c: ClaimContext) => void, match: RegExp, opts?: { duplicateOf?: string }) => {
  const c = base(); mut(c)
  const r = scrubClaim(c, opts)
  assert.equal(r.pass, false, `expected scrub to fail for ${match}`)
  assert.ok(r.errors.some(e => match.test(e)), `no error matching ${match}: ${r.errors.join(' | ')}`)
}
fails(c => { c.provider.npi = null }, /NPI/)
fails(c => { c.provider.npi = '123' }, /NPI/)
fails(c => { c.coverage = null }, /no active primary coverage/)
fails(c => { c.coverage!.memberId = '' }, /member ID/)
fails(c => { c.payerId = null }, /payer ID/)
fails(c => { c.facility.facilityType = 'OTHER' }, /place-of-service/)
fails(c => { c.facility.address = 'nowhere' }, /Facility address/)
fails(c => { c.practice = null }, /practice/i)
fails(c => { c.practice!.tin = null }, /TIN/)
fails(c => { c.practice!.address = null }, /Practice address/)
fails(c => { c.fees = {} }, /No fee/)
fails(c => { c.visit.note = null }, /no CPT/)
fails(c => { (c.visit.note!.cptCodes as unknown[]).push({ code: '1234' }) }, /5-character/)
fails(c => { c.visit.note!.diagnoses = [] }, /no diagnosis/)
fails(c => { c.visit.note!.diagnoses = [{ icd10: 'XX', description: '' }] }, /ICD-10/)
fails(c => { c.visit.visitDate = new Date('2026-11-25T15:00:00Z') }, /future/)
fails(() => { /* duplicate */ }, /Duplicate of claim QMD-2026-0099/, { duplicateOf: 'QMD-2026-0099' })

// ── 277CA from the synchronous response (X12) ──
const isa = 'ISA*00*          *00*          *ZZ*SENDER         *ZZ*RECEIVER       *240702*0815*^*00501*000000001*0*T*:~'
assert.equal(isa.length, 106)
const x12 = (stc: string) => `${isa}GS*HN*A*B*20240702*0815*1*X*005010X214~ST*277*0001~${stc}~SE*3*0001~GE*1*1~IEA*1*000000001~`
const ok = parseX12Statuses(x12('STC*A1:19:PR*20240702*WQ*220.00'))
assert.deepEqual(ok.map(c => [c.category, c.statusCode, c.entity]), [['A1', '19', 'PR']])
assert.equal(outcomeOf(ok), 'accepted')
const rej = parseX12Statuses(x12('STC*A7:164:85*20240702*U*220.00'))
assert.equal(outcomeOf(rej), 'rejected')
assert.deepEqual(parseX12Statuses('not x12'), [])
assert.equal(outcomeOf([]), 'unknown')

// ── 277CA report JSON (Stedi docs example shape) ──
const r277 = { transactions: [{ payers: [{ claimStatusTransactions: [{
  claimTransactionBatchNumber: '01J1SNRJ0FP4ZE6EFWM4G4XB3N',
  claimStatusDetails: [{ patientClaimStatusDetails: [{ claims: [{ claimStatus: {
    patientAccountNumber: 'QMD-2026-0001', referencedTransactionTraceNumber: 'QMD-2026-0001',
    informationClaimStatuses: [{ statusInformationEffectiveDate: '20240702', informationStatuses: [
      { healthCareClaimStatusCategoryCode: 'A1', statusCode: '19', entityIdentifierCode: 'PR', statusCodeValue: 'Entity acknowledges receipt of claim/encounter.' },
      { healthCareClaimStatusCategoryCode: 'A2', statusCode: '20', entityIdentifierCode: 'QC', statusCodeValue: 'Accepted for processing.' }] }] } }] }] }],
}] }] }] }
const a = parse277Report(r277)
assert.equal(a.length, 1)
assert.equal(a[0].pcn, 'QMD-2026-0001')
assert.equal(a[0].correlationId, '01J1SNRJ0FP4ZE6EFWM4G4XB3N')
assert.equal(outcomeOf(a[0].codes), 'accepted')
assert.deepEqual(a[0].codes.map(c => c.category), ['A1', 'A2'])
assert.deepEqual(parse277Report({}), [])

// ── 835 ERA report JSON + payment outcomes ──
const era = (paid: string, pr: string, claimAdj: unknown[], lineAdj: unknown[], lineAllowed = '125', status = '1') => ({ transactions: [{
  paymentAndRemitReassociationDetails: { checkOrEFTTraceNumber: 'TRN123' },
  detailInfo: [{ paymentInfo: [{
    claimPaymentInfo: { patientControlNumber: 'QMD-2026-0001', claimStatusCode: status, totalClaimChargeAmount: '125', claimPaymentAmount: paid, patientResponsibilityAmount: pr },
    claimAdjustments: claimAdj,
    serviceLines: [{ lineItemControlNumber: 'QMD-2026-0001-L1', servicePaymentInformation: { adjudicatedProcedureCode: '99308', lineItemChargeAmount: '125', lineItemProviderPaymentAmount: paid },
      serviceSupplementalAmounts: { allowedActual: lineAllowed }, serviceAdjustments: lineAdj,
      healthCareCheckRemarkCodes: [{ codeListQualifierCode: 'HE', remarkCode: 'N130', remark: 'Consult plan benefit documents' }] }],
  }] }],
}] })
const ours = [{ lineNumber: 1, lineControlNumber: 'QMD-2026-0001-L1', cptCode: '99308' }]
// fully paid: $100 paid + $25 contractual (CO-45) = $125 charge
const full = parseEraReport(era('100', '0', [{ claimAdjustmentGroupCode: 'CO', adjustmentReasonCode1: '45', adjustmentReason1: 'Charge exceeds fee schedule', adjustmentAmount1: '25' }], [{ claimAdjustmentGroupCode: 'CO', adjustmentReasonCode1: '45', adjustmentAmount1: '25' }]))[0]
assert.equal(full.pcn, 'QMD-2026-0001'); assert.equal(full.traceNumber, 'TRN123')
const fo = computeEraOutcome(125, full, ours)
assert.equal(fo.status, 'FullPaidClosed'); assert.equal(fo.totalPaid, 100); assert.equal(fo.totalAdjustment, 25); assert.equal(fo.patientResponsibility, 0)
assert.equal(fo.lines[0].lineNumber, 1); assert.equal(fo.lines[0].paid, 100); assert.equal(fo.lines[0].reasons[0].code, '45'); assert.equal(fo.lines[0].remarks[0].code, 'N130')
// paid with patient responsibility (docs example: 500 paid + 300 PR of 800)
const pr = computeEraOutcome(800, parseEraReport({ transactions: [{ detailInfo: [{ paymentInfo: [{ claimPaymentInfo: { patientControlNumber: 'X', claimStatusCode: '1', totalClaimChargeAmount: '800', claimPaymentAmount: '500', patientResponsibilityAmount: '300' }, serviceLines: [] }] }] }] })[0], [])
assert.equal(pr.status, 'FullPaidClosed'); assert.equal(pr.patientResponsibility, 300)
// partial: $50 paid of $125, nothing explaining the rest -> still owed
const part = computeEraOutcome(125, parseEraReport(era('50', '0', [], [], '125'))[0], ours)
assert.equal(part.status, 'PartialPaidPending')
// denied: $0 paid
const den = computeEraOutcome(125, parseEraReport(era('0', '0', [{ claimAdjustmentGroupCode: 'CO', adjustmentReasonCode1: '16', adjustmentReason1: 'Missing information', adjustmentAmount1: '125' }], [], '0', '4'))[0], ours)
assert.equal(den.status, 'Denied'); assert.match(den.summary, /Denied/); assert.equal(den.reasons[0].code, '16')
assert.deepEqual(parseEraReport({}), [])

// ── webhook signature (Standard Webhooks) ──
const secretRaw = Buffer.from('super-secret-key-bytes-1234567890')
const secret = 'whsec_' + secretRaw.toString('base64')
const body = '{"id":"evt_1","type":"transaction.processed"}'
const ts = String(Math.floor(Date.now() / 1000))
const sig = createHmac('sha256', secretRaw).update(`msg_1.${ts}.${body}`).digest('base64')
const hdr = (over: Partial<{ id: string; timestamp: string; signature: string }> = {}) => ({ id: 'msg_1', timestamp: ts, signature: `v1,${sig}`, ...over })
assert.equal(verifyStediSignature(hdr(), body, secret), true)
assert.equal(verifyStediSignature(hdr({ signature: `v1,AAAA v1,${sig}` }), body, secret), true) // rotation: any match
assert.equal(verifyStediSignature(hdr(), body + ' ', secret), false)                          // tampered body
assert.equal(verifyStediSignature(hdr({ id: 'msg_2' }), body, secret), false)                  // tampered id
assert.equal(verifyStediSignature(hdr(), body, 'whsec_' + Buffer.from('other').toString('base64')), false)
assert.equal(verifyStediSignature(hdr({ timestamp: String(Number(ts) - 3600) }), body, secret), false) // stale / replay
assert.equal(verifyStediSignature({ id: null, timestamp: null, signature: null }, body, secret), false)
assert.equal(verifyStediSignature(hdr(), body, ''), false)

// ── fee schedule parsing ──
{
  const r = parseFeeCsv('cpt_code,description,amount\n11721,"Debridement, nails 6+",$85.00\n99308,Subsequent NF care,125\n11721,dup wins,90')
  assert.deepEqual(r.errors, [])
  assert.deepEqual(r.items, [{ cptCode: '11721', amount: 90, description: 'dup wins' }, { cptCode: '99308', amount: 125, description: 'Subsequent NF care' }])
  assert.deepEqual(parseFeeCsv('11720\t85\n  g0127 , "1,234.50"').items.map(i => [i.cptCode, i.amount]), [['11720', 85], ['G0127', 1234.5]]) // tab pair + comma-grouped amount (3 cells)
  const bad = parseFeeCsv('1172,85\n11721,0\n11722,abc\n11723,100000.01')
  assert.equal(bad.errors.length, 4); assert.match(bad.errors[0], /^Line 1:/)
  assert.deepEqual(parseFeeCsv('').errors, ['No rows found'])
  assert.equal(typeof normalizeFee('11721', 85.555), 'object'); assert.equal((normalizeFee('11721', 85.555) as { amount: number }).amount, 85.56)
}

// ── facility rules ──
const two = [{ id: 'a' }, { id: 'b' }]
assert.equal(pickBillingPractice([two[0]], [])?.id, 'a')                // one practice: that one
assert.equal(pickBillingPractice(two, ['b'])?.id, 'b')                  // several: the provider's
assert.equal(pickBillingPractice(two, []), null)                        // provider in none: never guess
assert.equal(pickBillingPractice(two, ['a', 'b']), null)                // provider in both: never guess
assert.equal(pickBillingPractice([], ['a']), null)
assert.equal(formatZip('123456789'), '12345-6789')
assert.equal(formatZip('12345-'), '12345-')
assert.equal(formatZip('12345'), '12345')
assert.ok(ZIP_PLUS4.test('12345') && ZIP_PLUS4.test('12345-6789') && !ZIP_PLUS4.test('12345-67') && !ZIP_PLUS4.test('123456789'))
assert.deepEqual(parseFacilityBilling({ zipCode: '123456789' }), { data: { zipCode: '12345-6789' } })
assert.ok('error' in parseFacilityBilling({ zipCode: '1234' }))
const zipPayload = (zipCode: string) => (buildClaim({ ...base(), facility: { ...base().facility, addr: { addressLine1: '1 A St', city: 'Miami', state: 'FL', zipCode } } }).payload as any).claimInformation.serviceFacilityLocation.address.postalCode // eslint-disable-line @typescript-eslint/no-explicit-any
assert.equal(zipPayload('33101-1234'), '331011234')                    // Stedi: nine digits, no punctuation
assert.equal(zipPayload('33101'), '33101')                             // never padded
assert.equal(claimDelayDays({}), 2)
assert.equal(claimDelayDays(null), 2)
assert.equal(claimDelayDays({ claimGenerationDelayDays: 0 }), 0)
for (const bad of [-1, 31, 2.5, null, '5']) assert.ok('error' in parsePreferences({ claimGenerationDelayDays: bad }))
assert.ok('data' in parsePreferences({ claimGenerationDelayDays: 30 }))
assert.ok('error' in parsePracticeIds([]))
assert.deepEqual(parsePracticeIds(['a', 'a', 'b']), { data: ['a', 'b'] })
assert.ok('error' in parseContacts([{ contactType: 'CEO', firstName: 'x' }]))
assert.ok('error' in parseContacts([{ contactType: 'DON' }]))
assert.ok('data' in parseContacts([{ contactType: 'UNIT_MANAGER', phone: '555' }]))
assert.deepEqual(serviceTypesOf([{ practice: { serviceTypes: [{ careflowType: 'x' }] } }, { practice: { serviceTypes: [{ careflowType: 'x' }, { careflowType: 'y' }] } }]), ['x', 'y'])

// ── practice rules ──
assert.ok(isValidNpi('1234567893') && isValidNpi('1999999984'))
assert.ok(!isValidNpi('1234567890') && !isValidNpi('123456789') && !isValidNpi('12345678934'))
assert.equal(formatTin('123456789'), '12-3456789')
assert.equal(formatTin('12-'), '12')
const goodPractice = { tin: '123456789', groupNpi: '1234567893', addressLine1: '1 A St', city: 'Miami', state: 'fl', zip: '331014567', taxonomyCode: '213e00000x' }
assert.deepEqual(parsePracticeFields(goodPractice, false), { data: { ...goodPractice, tin: '12-3456789', state: 'FL', zip: '33101-4567', taxonomyCode: '213E00000X', addressLine2: null }, errors: {} })
assert.deepEqual(Object.keys(parsePracticeFields({}, false).errors).sort(), ['addressLine1', 'city', 'groupNpi', 'state', 'tin', 'zip'])
assert.deepEqual(parsePracticeFields({}, true), { data: {}, errors: {} })               // PUT {active} stays allowed
assert.ok(parsePracticeFields({ tin: 'ab12-3456789' }, true).errors.tin)                 // no silent cleanup of junk
assert.ok(parsePracticeFields({ taxonomyCode: '213E' }, true).errors.taxonomyCode)
assert.ok('error' in parseInsuranceGroupIds([{ payerName: 'Molina' }]))
assert.ok('error' in parseInsuranceGroupIds([{ payerName: 'A', payerId: 'x1', groupId: '1' }, { payerName: 'B', payerId: 'X1', groupId: '2' }]))
{
  const billing = (mut: (c: ClaimContext) => void) => { const c = base(); mut(c); return (buildClaim(c).payload as any).billing } // eslint-disable-line @typescript-eslint/no-explicit-any
  const rows = [{ payerName: 'Medicare', payerId: null, groupId: 'BY-NAME' }, { payerName: 'Other label', payerId: 'CMS', groupId: 'BY-ID' }]
  assert.equal(billing(c => { c.practice!.insuranceGroupIds = rows }).commercialNumber, 'BY-ID')
  assert.equal(billing(c => { c.practice!.insuranceGroupIds = [rows[0]] }).commercialNumber, 'BY-NAME')
  assert.equal(billing(c => { c.practice!.insuranceGroupIds = [{ payerName: 'Medicare', payerId: '87726', groupId: 'X' }] }).commercialNumber, undefined)
  assert.equal(billing(() => {}).commercialNumber, undefined)
  assert.equal(billing(c => { c.practice!.taxonomyCode = '193200000X' }).taxonomyCode, '193200000X')
  assert.deepEqual(billing(c => { c.practice!.addr = { addressLine1: '5 New Rd', city: 'Miami', state: 'FL', zipCode: '33101-4567' } }).address, { address1: '5 New Rd', city: 'Miami', state: 'FL', postalCode: '331014567' })
  assert.equal(billing(c => { c.practice!.groupNpi = null }).npi, '')                    // no provider-NPI fallback
}
fails(c => { c.practice!.groupNpi = null }, /Group NPI/)
fails(c => { c.practice!.groupNpi = '1234567890' }, /Group NPI/)
fails(c => { c.practice!.address = '200 Ocean Dr, Miami Beach, FL 33139' }, /nine digits/)

// ── provider taxonomy + insurance IDs ──
{
  const rendering = (mut: (c: ClaimContext) => void) => { const c = base(); mut(c); return (buildClaim(c).payload as any).claimInformation.serviceLines[0].renderingProvider } // eslint-disable-line @typescript-eslint/no-explicit-any
  assert.equal(rendering(c => { c.provider.taxonomyCode = '213ES0103X'; c.practice!.taxonomyCode = '193200000X' }).taxonomyCode, '213ES0103X')
  assert.equal(rendering(c => { c.practice!.taxonomyCode = '193200000X' }).taxonomyCode, '193200000X')
  assert.equal(rendering(() => {}).taxonomyCode, '213E00000X')
  assert.equal(rendering(c => { c.provider.insuranceIds = [{ payerName: 'x', payerId: 'CMS', insuranceId: 'P-1' }] }).commercialNumber, 'P-1')
  assert.equal(rendering(c => { c.provider.insuranceIds = [{ payerName: 'medicare', payerId: null, insuranceId: 'P-2' }] }).commercialNumber, 'P-2')
  assert.equal(rendering(c => { c.provider.insuranceIds = [{ payerName: 'Medicare', payerId: '87726', insuranceId: 'P-3' }] }).commercialNumber, undefined)
  assert.equal('commercialNumber' in rendering(() => {}), false)
}
assert.deepEqual(parseInsuranceIds([{ payerName: ' Molina ', payerId: 'abc', insuranceId: ' 7 ' }]), { data: [{ payerName: 'Molina', payerId: 'ABC', insuranceId: '7' }] })
assert.ok('error' in parseInsuranceIds([{ payerName: 'Molina', insuranceId: ' ' }]))
assert.deepEqual(parseTaxonomy(' 213e00000x '), { code: '213E00000X', error: null })
assert.deepEqual(parseTaxonomy(''), { code: null, error: null })
assert.ok(parseTaxonomy('213E').error)
assert.ok(parseTaxonomy('213E00000X1').error)

// ── payer mapping rows ──
assert.equal(payerKey('  FL  MCD MNG-Molina   Healthcare '), 'fl mcd mng-molina healthcare')
assert.deepEqual(parsePayerMapping({ payerName: ' Medicare  B ', stediPayerId: ' cms ', payerType: 'Medicare' }), { data: { displayName: 'Medicare B', labelKey: 'medicare b', stediPayerId: 'CMS', payerType: 'Medicare' } })
assert.ok('error' in parsePayerMapping({ payerName: 'x' }))
assert.ok('error' in parsePayerMapping({ payerName: 'x', stediPayerId: 'A B' }))
assert.ok('error' in parsePayerMapping({ payerType: 'Nope' }, true))
assert.deepEqual(parsePayerMapping({ active: false }, true), { data: { active: false } })

console.log('claims selftest: all assertions passed')
