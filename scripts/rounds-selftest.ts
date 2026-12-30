// Run: TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only scripts/rounds-selftest.ts
import assert from 'node:assert/strict'
import { addDays, dayList, dayOfWeek, expandSchedule, findConflict, firstClash, isYmd, mondayOf, occursOn, parseException, parseSchedule, providerLabel, type Schedule, type ScheduleException } from '../lib/rounds'

// 2027-01-04 is a Monday.
assert.equal(dayOfWeek('2027-01-04'), 1)
assert.equal(mondayOf('2027-01-10'), '2027-01-04') // Sunday belongs to the week before it
assert.equal(mondayOf('2027-01-04'), '2027-01-04')
assert.equal(addDays('2026-12-31', 1), '2027-01-01')
assert.ok(isYmd('2028-02-29'))
assert.ok(!isYmd('2027-02-29') && !isYmd('2027-1-4') && !isYmd(null))

const make = (over: Partial<Schedule> = {}): Schedule => ({
  id: 's1', providerId: 'p1', providerName: 'Dr. One', providerCredentials: 'DPM', facilityId: 'f1', facilityName: 'Oak',
  practiceId: 'pr1', practiceName: 'Practice', frequency: 'weekly', daysOfWeek: [1, 3, 5], startDate: '2027-01-04',
  endDate: null, biweeklyAnchor: null, oneOff: false, exceptions: [], ...over,
})
const dates = (s: Schedule, from = '2027-01-04', to = '2027-01-31') => expandSchedule(s, from, to).map(o => o.date)

// weekly
assert.deepEqual(dates(make(), '2027-01-04', '2027-01-17'), ['2027-01-04', '2027-01-06', '2027-01-08', '2027-01-11', '2027-01-13', '2027-01-15'])
assert.deepEqual(dates(make(), '2026-12-28', '2027-01-03'), []) // before it starts
// starts mid-week
assert.deepEqual(dates(make({ startDate: '2027-01-06' }), '2027-01-04', '2027-01-10'), ['2027-01-06', '2027-01-08'])
// end date stops it (inclusive)
assert.deepEqual(dates(make({ endDate: '2027-01-08' })), ['2027-01-04', '2027-01-06', '2027-01-08'])
// bi-weekly skips alternate weeks, also across a year boundary
assert.deepEqual(dates(make({ frequency: 'biweekly', daysOfWeek: [1], biweeklyAnchor: '2027-01-04' })), ['2027-01-04', '2027-01-18'])
assert.deepEqual(dates(make({ frequency: 'biweekly', daysOfWeek: [1], startDate: '2026-12-21', biweeklyAnchor: '2026-12-21' })), ['2027-01-04', '2027-01-18'])
assert.deepEqual(dates(make({ frequency: 'biweekly', daysOfWeek: [0], startDate: '2027-01-04', biweeklyAnchor: '2027-01-04' })), ['2027-01-10', '2027-01-24'])

// one-off: exactly one day, end date and frequency ignored
assert.deepEqual(dates(make({ oneOff: true, startDate: '2027-01-12', daysOfWeek: [2], endDate: '2027-01-01', frequency: 'biweekly' })), ['2027-01-12'])

// exceptions
const ex = (e: Partial<ScheduleException>): ScheduleException => ({ id: 'e1', type: 'cancelled', date: '2027-01-06', ...e })
const week = (e: ScheduleException) => expandSchedule(make({ exceptions: [e] }), '2027-01-04', '2027-01-10')
const cancelled = week(ex({}))
assert.equal(cancelled.length, 3) // kept, marked cancelled (the calendar strikes it through)
assert.equal(cancelled[1].exception?.type, 'cancelled')
assert.deepEqual(week(ex({ type: 'rescheduled', newDate: '2027-01-07' })).map(o => o.date), ['2027-01-04', '2027-01-07', '2027-01-08'])
assert.deepEqual(week(ex({ type: 'rescheduled', newDate: '2027-01-20' })).map(o => o.date), ['2027-01-04', '2027-01-08'])
const movedIn = expandSchedule(make({ exceptions: [ex({ type: 'rescheduled', newDate: '2027-01-21' })] }), '2027-01-21', '2027-01-21')
assert.equal(movedIn[0].exception?.originalDate, '2027-01-06')
const moved = week(ex({ type: 'relocated', newFacilityId: 'f2', newFacilityName: 'Elm' }))[1]
assert.deepEqual([moved.facilityId, moved.facilityName, moved.exception?.originalFacilityName], ['f2', 'Elm', 'Oak'])
const swapped = week(ex({ type: 'provider_swap', newProviderId: 'p2', newProviderName: 'Dr. Two' }))[1]
assert.deepEqual([swapped.providerId, swapped.providerName, swapped.exception?.originalProviderName], ['p2', 'Dr. Two', 'Dr. One'])
// an exception on a day the pattern no longer covers is ignored
assert.deepEqual(expandSchedule(make({ endDate: '2027-01-05', exceptions: [ex({ type: 'rescheduled', newDate: '2027-01-07' })] }), '2027-01-04', '2027-01-10').map(o => o.date), ['2027-01-04'])

// combined changes on one day
const both = week(ex({ type: 'provider_swap', newProviderId: 'p2', newProviderName: 'Dr. Two', newFacilityId: 'f2', newFacilityName: 'Elm' }))[1]
assert.deepEqual([both.providerName, both.facilityName], ['Dr. Two', 'Elm'])
const all = week(ex({ type: 'rescheduled', newDate: '2027-01-07', newProviderId: 'p2', newProviderName: 'Dr. Two', newFacilityId: 'f2', newFacilityName: 'Elm' }))
assert.deepEqual(all.map(o => o.date), ['2027-01-04', '2027-01-07', '2027-01-08'])
assert.deepEqual([all[1].providerName, all[1].facilityName, all[1].exception?.originalDate], ['Dr. Two', 'Elm', '2027-01-06'])
// cancelling overrides the rest
const off = week(ex({ type: 'cancelled', newDate: '2027-01-07', newProviderId: 'p2', newProviderName: 'Dr. Two' }))
assert.deepEqual([off[1].date, off[1].providerName], ['2027-01-06', 'Dr. One'])
const fields = { newDate: '2027-01-07', newProviderId: 'p2', newFacilityId: 'f2', note: ' Covering ' }
assert.deepEqual(parseException(fields), { data: { type: 'rescheduled', ...fields, note: 'Covering' } })
assert.deepEqual(parseException({ ...fields, newDate: '' }), { data: { type: 'provider_swap', ...fields, newDate: null, note: 'Covering' } })
assert.deepEqual(parseException({ ...fields, cancelled: true }), { data: { type: 'cancelled', newDate: null, newProviderId: null, newFacilityId: null, note: 'Covering' } })
assert.ok('errors' in parseException({}))

// double booking
const rounds = [
  ...expandSchedule(make(), '2027-01-06', '2027-01-06'),
  ...expandSchedule(make({ id: 's2', providerId: 'p2', facilityId: 'f2' }), '2027-01-06', '2027-01-06'),
]
const want = { date: '2027-01-06', providerId: 'p2', facilityId: 'f2' }
assert.equal(findConflict(rounds, want, { scheduleId: 's1', date: '2027-01-06' })?.scheduleId, 's2') // cover or move onto a booked pair
assert.equal(findConflict(rounds, want, { scheduleId: 's2', date: '2027-01-06' }), null) // a round does not clash with itself
assert.equal(findConflict(rounds, { ...want, facilityId: 'f1' }, { scheduleId: 's1', date: '2027-01-06' }), null) // another facility is fine
assert.equal(findConflict(expandSchedule(make({ id: 's2', providerId: 'p2', facilityId: 'f2', exceptions: [ex({})] }), '2027-01-06', '2027-01-06'), want, { scheduleId: 's1', date: '2027-01-06' }), null) // cancelled rounds do not count
const movedOnto = expandSchedule(make({ id: 's3', exceptions: [ex({ type: 'provider_swap', newProviderId: 'p2', newProviderName: 'Dr. Two', newFacilityId: 'f2', newFacilityName: 'Elm' })] }), '2027-01-06', '2027-01-06')
assert.equal(findConflict(movedOnto, want, { scheduleId: 's1', date: '2027-01-06' })?.scheduleId, 's3') // an earlier cover counts

// clashes
const bi = (anchor: string) => make({ frequency: 'biweekly', daysOfWeek: [1], startDate: anchor, biweeklyAnchor: anchor })
assert.equal(firstClash(make(), make({ startDate: '2027-02-01', daysOfWeek: [3] })), '2027-02-03')
assert.equal(firstClash(make(), make({ daysOfWeek: [2, 4] })), null)
assert.equal(firstClash(bi('2027-01-04'), bi('2027-01-11')), null) // alternate fortnights
assert.equal(firstClash(bi('2027-01-04'), bi('2027-01-18')), '2027-01-18')
assert.equal(firstClash(make({ endDate: '2027-01-08' }), make({ startDate: '2027-01-11' })), null)
assert.equal(firstClash(make(), make({ oneOff: true, startDate: '2027-01-13', daysOfWeek: [3] })), '2027-01-13')
assert.ok(occursOn(make(), '2027-03-01'))

// input
const base = { practiceId: 'a', facilityId: 'b', providerId: 'c', daysOfWeek: [5, 1, 1], startDate: '2027-01-06' }
const parsed = parseSchedule(base)
assert.ok('data' in parsed && parsed.data.daysOfWeek.join() === '1,5' && parsed.data.biweeklyAnchor === null)
// starts Wednesday, rounds Monday: the first Monday's week is the first active week
const biParsed = parseSchedule({ ...base, frequency: 'biweekly', daysOfWeek: [1] })
assert.ok('data' in biParsed && biParsed.data.biweeklyAnchor === '2027-01-11')
const single = parseSchedule({ ...base, oneOff: true, daysOfWeek: [], endDate: '2027-02-01', frequency: 'biweekly' })
assert.ok('data' in single && single.data.daysOfWeek.join() === '3' && single.data.endDate === null && single.data.frequency === 'weekly')
assert.ok('errors' in parseSchedule({ ...base, daysOfWeek: [7] }))
assert.ok('errors' in parseSchedule({ ...base, endDate: '2027-01-05' }))
assert.ok('errors' in parseSchedule({ ...base, endDate: '2027-01-07' })) // no Monday or Friday in range
assert.ok('errors' in parseSchedule({}))
assert.ok('errors' in parseException({ type: 'rescheduled' }))
assert.ok('errors' in parseException({ type: 'note', note: '  ' }))
assert.ok('errors' in parseException({ type: 'bogus' }))
const only = parseException({ type: 'cancelled', newProviderId: 'x', newDate: '2027-01-07' })
assert.ok('data' in only && only.data.newProviderId === null && only.data.newDate === null)

assert.equal(providerLabel({ firstName: 'Ann', lastName: 'Lee', credentials: 'DPM' }), 'Dr. Lee')
assert.equal(providerLabel({ firstName: 'Ann', lastName: 'Lee', credentials: 'NP' }), 'Ann Lee')
assert.equal(dayList([0, 5, 1]), 'Mon, Fri, Sun')

console.log('rounds selftest: all assertions passed')
