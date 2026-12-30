'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import Button from '@/app/components/Button'
import { useApi } from '@/app/billing/ClaimsKit'
import { fmtDay, parseException, type Occurrence } from '@/lib/rounds'
import { input, personName, type Named, type Person } from './shared'

/** One line saying how this day differs from the pattern. */
export function changeText(o: Occurrence): string | null {
  const e = o.exception
  if (!e) return null
  if (e.type === 'cancelled') return 'Cancelled'
  const changes = [
    e.newDate && `Moved from ${fmtDay(e.originalDate, { weekday: 'short', month: 'short', day: 'numeric' })}`,
    e.newProviderId && `Covering for ${e.originalProviderName}`,
    e.newFacilityId && `Relocated from ${e.originalFacilityName}`,
  ].filter(Boolean)
  return changes.join(' · ') || 'Has a note'
}

export default function OccurrenceModal({ o, canEdit, onClose, onSaved }: {
  o: Occurrence
  canEdit: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])

  const e = o.exception
  const date = e?.originalDate ?? o.date
  const providerId = e?.originalProviderId ?? o.providerId
  const facilityId = e?.originalFacilityId ?? o.facilityId
  const providers = useApi<{ items: Person[] }>(canEdit ? `/api/scheduler/providers?practiceId=${o.practiceId}` : null)
  const facilities = useApi<{ items: Named[] }>(canEdit ? `/api/scheduler/facilities?practiceId=${o.practiceId}` : null)

  const [cancelled, setCancelled] = useState(e?.type === 'cancelled')
  const [newDate, setNewDate] = useState(e?.newDate ?? '')
  const [newProviderId, setNewProviderId] = useState(e?.newProviderId ?? '')
  const [newFacilityId, setNewFacilityId] = useState(e?.newFacilityId ?? '')
  const [note, setNote] = useState(e?.note ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const anything = cancelled || newDate || newProviderId || newFacilityId || note.trim()

  const send = async (method: string, url: string, body?: Record<string, unknown>) => {
    setBusy(true)
    setError(null)
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    const data = await r.json().catch(() => ({}))
    setBusy(false)
    if (r.ok) return onSaved()
    // Double booking is allowed once the user has seen it.
    if (data.conflict && !body?.confirm) {
      if (window.confirm(data.error)) send(method, url, { ...body, confirm: true })
      return
    }
    setError(data.error ?? 'Save failed')
  }

  const save = () => {
    const body = { date, cancelled, newDate, newProviderId, newFacilityId, note }
    const parsed = parseException(body)
    if ('errors' in parsed) return setError(Object.values(parsed.errors)[0])
    if (e) send('PUT', `/api/scheduler/exceptions/${e.id}`, body)
    else send('POST', `/api/scheduler/schedules/${o.scheduleId}/exceptions`, body)
  }

  const details: [string, string][] = [
    ['Date', fmtDay(o.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })],
    ['Provider', o.providerName + (o.providerCredentials ? `, ${o.providerCredentials}` : '')],
    ['Facility', o.facilityName],
    ['Practice', o.practiceName],
    ['Pattern', o.isOneOff ? 'Single day' : 'Recurring'],
  ]
  if (e) details.push(['Change', changeText(o) ?? ''])
  if (e?.note) details.push(['Note', e.note])

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="round-title" className="m-auto w-[min(32rem,94vw)] max-h-[90vh] rounded-xl border border-border bg-surface p-0 text-text backdrop:bg-black/40">
      <div className="p-5">
        <h2 id="round-title" className="text-lg font-semibold mb-3">Rounds details</h2>
        <dl className="grid grid-cols-[6rem_1fr] gap-y-1 text-sm mb-4">
          {details.map(([k, v]) => <div key={k} className="contents"><dt className="text-text-muted">{k}</dt><dd>{v}</dd></div>)}
        </dl>

        {canEdit && (
          <fieldset className="border-t border-border pt-3 space-y-2">
            <legend className="sr-only">Change this day</legend>
            <p className="text-sm font-medium">Change this day only</p>
            <label className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" checked={cancelled} onChange={ev => { setCancelled(ev.target.checked); setError(null) }} />
              Cancel this day
            </label>
            <label className="block text-xs text-text-muted">
              Change provider
              <select aria-label="Covering provider" className={`${input} block mt-1 w-full`} disabled={cancelled} value={newProviderId} onChange={ev => setNewProviderId(ev.target.value)}>
                <option value="">No change</option>
                {providers.data?.items.filter(p => p.active && p.id !== providerId).map(p => <option key={p.id} value={p.id}>{personName(p)}</option>)}
              </select>
            </label>
            <label className="block text-xs text-text-muted">
              Change facility
              <select aria-label="New facility" className={`${input} block mt-1 w-full`} disabled={cancelled} value={newFacilityId} onChange={ev => setNewFacilityId(ev.target.value)}>
                <option value="">No change</option>
                {facilities.data?.items.filter(f => f.active && f.id !== facilityId).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </label>
            <label className="block text-xs text-text-muted">
              Reschedule to another date
              <input type="date" aria-label="New date" className={`${input} block mt-1`} disabled={cancelled} value={newDate} onChange={ev => setNewDate(ev.target.value)} />
            </label>
            <textarea aria-label="Note" placeholder="Add a note" maxLength={500} rows={2} className={`${input} w-full`} value={note} onChange={ev => setNote(ev.target.value)} />
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          </fieldset>
        )}

        <div className="flex flex-wrap items-center gap-2 mt-4">
          {canEdit && <Button loading={busy} disabled={!anything} onClick={save}>Save</Button>}
          <Button variant="secondary" onClick={() => ref.current?.close()}>{canEdit ? 'Cancel' : 'Close'}</Button>
          {canEdit && e && <Button variant="ghost" disabled={busy} onClick={() => send('DELETE', `/api/scheduler/exceptions/${e.id}`)}>Undo change</Button>}
          {canEdit && <Link href={`/scheduler/${o.scheduleId}`} className="ml-auto text-sm text-primary hover:underline">Edit series</Link>}
        </div>
      </div>
    </dialog>
  )
}
