'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import PageShell from '@/app/components/PageShell'
import Button from '@/app/components/Button'
import { useApi } from '@/app/billing/ClaimsKit'
import { addDays, dayList, fmtDay, occursOn, todayYmd, type Pattern } from '@/lib/rounds'
import type { ScheduleListItem } from '@/lib/rounds-service'
import ScheduleForm, { saveSchedule } from '../ScheduleForm'
import { input, useAccess } from '../shared'

/**
 * Default takeover day: tomorrow, but never before the pattern begins. Bi-weekly series take the
 * next day they already meet, so saving does not flip them onto the other week.
 */
function takeoverDay(s: Pattern, today: string): string {
  if (s.oneOff) return s.startDate >= today ? s.startDate : addDays(today, 1)
  const day = s.startDate > today ? s.startDate : addDays(today, 1)
  if (s.frequency === 'biweekly') {
    for (let i = 0, d = day; i < 21; i++, d = addDays(d, 1)) if (occursOn(s, d)) return d
  }
  return day
}

function EndSchedule({ s }: { s: ScheduleListItem }) {
  const router = useRouter()
  const [endDate, setEndDate] = useState(s.endDate ?? todayYmd())
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const save = async (value: string | null) => {
    setBusy(true)
    const r = await saveSchedule('PUT', `/api/scheduler/schedules/${s.id}`, { endDate: value })
    setBusy(false)
    if ('errors' in r) setError(Object.values(r.errors)[0])
    else router.push('/scheduler/active')
  }

  return (
    <div className="bg-surface border border-border rounded-lg p-5 max-w-xl">
      <p className="text-sm text-text-muted mb-3">Rounds up to and including this date stay on the calendar. Nothing is scheduled after it.</p>
      <label className="block text-sm font-medium text-text mb-1" htmlFor="end-date">End date</label>
      <input id="end-date" type="date" className={input} min={s.startDate} value={endDate} onChange={e => setEndDate(e.target.value)} />
      {error && <p role="alert" className="text-sm text-red-600 mt-2">{error}</p>}
      <div className="flex gap-2 mt-4">
        <Button loading={busy} disabled={!endDate} onClick={() => save(endDate)}>Save end date</Button>
        {s.endDate && <Button variant="secondary" disabled={busy} onClick={() => save(null)}>Remove end date</Button>}
      </div>
    </div>
  )
}

export default function EditSchedulePage() {
  const router = useRouter()
  const { id } = useParams<{ id: string }>()
  const { ready, canEdit } = useAccess()
  const schedule = useApi<ScheduleListItem>(`/api/scheduler/schedules/${id}`)
  const [mode, setMode] = useState<'series' | 'end'>('series')
  const [done, setDone] = useState<string | null>(null)
  const s = schedule.data

  const body = () => {
    if (schedule.error) return <p role="alert" className="text-sm text-red-600">{schedule.error}</p>
    if (!ready || !s) return <p className="text-sm text-text-muted">Loading...</p>
    if (!canEdit) return <p className="text-sm text-text-muted">Only admin and office staff can change schedules.</p>
    if (done) return <p role="status" className="text-sm rounded-lg px-4 py-3 bg-[#DCFCE7] text-[#15803D] max-w-xl">{done} <Link className="underline" href="/scheduler/active">Back to active schedules</Link></p>
    if (!s.active) return <p className="text-sm text-text-muted">This schedule is inactive.</p>

    const startDate = takeoverDay(s, todayYmd())
    return (
      <>
        <p className="text-sm text-text-muted mb-4">
          {s.providerName} at {s.facilityName} · {s.oneOff ? `single day, ${fmtDay(s.startDate)}` : `${s.frequency === 'biweekly' ? 'bi-weekly' : 'weekly'} on ${dayList(s.daysOfWeek)}, from ${fmtDay(s.startDate)}${s.endDate ? ` to ${fmtDay(s.endDate)}` : ''}`}
        </p>
        {!s.oneOff && (
          <div className="flex gap-2 mb-4">
            <Button size="sm" variant={mode === 'series' ? 'primary' : 'secondary'} aria-pressed={mode === 'series'} onClick={() => setMode('series')}>Edit series</Button>
            <Button size="sm" variant={mode === 'end' ? 'primary' : 'secondary'} aria-pressed={mode === 'end'} onClick={() => setMode('end')}>End schedule</Button>
          </div>
        )}
        {mode === 'end' && !s.oneOff ? <EndSchedule s={s} /> : (
          <ScheduleForm
            initial={{
              practiceId: s.practiceId, facilityId: s.facilityId, providerId: s.providerId, frequency: s.frequency,
              daysOfWeek: s.daysOfWeek, oneOff: s.oneOff, startDate, endDate: s.endDate && s.endDate >= startDate ? s.endDate : '',
            }}
            dateLabel="Effective from"
            dateHint={`The current pattern stays on the calendar up to the day before.${s.frequency === 'biweekly' ? ' Bi-weekly rounds count from the first round on or after this date.' : ''}`}
            onSubmit={async values => {
              const r = await saveSchedule('PUT', `/api/scheduler/schedules/${s.id}`, values)
              if ('errors' in r) return r.errors
              const dropped = Number(r.data.dropped ?? 0)
              if (dropped) setDone(`Saved. ${dropped} single-day change${dropped === 1 ? '' : 's'} did not fit the new pattern and no longer apply.`)
              else router.push('/scheduler/active')
              return null
            }}
          />
        )}
      </>
    )
  }

  return (
    <PageShell breadcrumb={[{ label: 'Scheduler', href: '/scheduler' }, { label: 'Active schedules', href: '/scheduler/active' }, { label: 'Edit' }]}>
      <h1 className="text-2xl font-semibold text-text mb-1">Edit schedule</h1>
      {body()}
    </PageShell>
  )
}
