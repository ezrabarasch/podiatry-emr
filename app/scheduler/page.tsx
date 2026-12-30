'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import PageShell from '@/app/components/PageShell'
import Button from '@/app/components/Button'
import { useApi } from '@/app/billing/ClaimsKit'
import { addDays, DAY_NAMES, dayOfWeek, fmtDay, mondayOf, todayYmd, type Occurrence } from '@/lib/rounds'
import OccurrenceModal, { changeText } from './OccurrenceModal'
import { input, personName, providerColors, useAccess, type Named, type Person } from './shared'

type View = 'day' | 'week' | 'month'
const MONTH_LIMIT = 3

const monthStart = (d: string) => `${d.slice(0, 7)}-01`
const nextMonth = (d: string) => monthStart(addDays(monthStart(d), 32))

/** Weeks run Monday to Sunday. */
function rangeFor(view: View, date: string): [string, string] {
  if (view === 'day') return [date, date]
  if (view === 'week') return [mondayOf(date), addDays(mondayOf(date), 6)]
  return [mondayOf(monthStart(date)), addDays(mondayOf(addDays(nextMonth(date), -1)), 6)]
}

function step(view: View, date: string, dir: 1 | -1): string {
  if (view === 'day') return addDays(date, dir)
  if (view === 'week') return addDays(date, 7 * dir)
  return dir === 1 ? nextMonth(date) : monthStart(addDays(monthStart(date), -1))
}

function rangeLabel(view: View, date: string): string {
  if (view === 'day') return fmtDay(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
  if (view === 'month') return fmtDay(date, { month: 'long', year: 'numeric' })
  const [from, to] = rangeFor('week', date)
  return `${fmtDay(from, { month: 'long', day: 'numeric' })} – ${fmtDay(to, { month: 'long', day: 'numeric', year: 'numeric' })}`
}

function Chip({ o, color, truncate, onClick }: { o: Occurrence; color: string; truncate: boolean; onClick: () => void }) {
  const cancelled = o.exception?.type === 'cancelled'
  const change = changeText(o)
  const label = `${o.providerName} — ${o.facilityName}`
  return (
    <button
      type="button"
      onClick={onClick}
      title={change ? `${label} (${change})` : label}
      className={`block w-full text-left rounded border-l-4 px-1.5 py-1 text-xs ${cancelled ? 'bg-slate-100 text-slate-400 border-slate-300 line-through' : color} break-words ${truncate ? 'line-clamp-2' : ''}`}
    >
      {change && !cancelled && <span aria-label={change} className="mr-1">{o.exception?.type === 'note' ? '✎' : '⇄'}</span>}
      {label}
    </button>
  )
}

export default function SchedulerPage() {
  const router = useRouter()
  const { ready, canEdit } = useAccess()
  const [view, setView] = useState<View>('week')
  const [date, setDate] = useState(todayYmd)
  const [providerId, setProviderId] = useState('')
  const [facilityId, setFacilityId] = useState('')
  const [selected, setSelected] = useState<Occurrence | null>(null)

  const [from, to] = rangeFor(view, date)
  const query = new URLSearchParams({ from, to, ...(providerId && { providerId }), ...(facilityId && { facilityId }) })
  const calendar = useApi<{ items: Occurrence[] }>(ready ? `/api/scheduler/calendar?${query}` : null)
  const providers = useApi<{ items: (Person & { createdAt: string })[] }>('/api/scheduler/providers')
  const facilities = useApi<{ items: Named[] }>('/api/scheduler/facilities')
  const items = calendar.data?.items ?? []
  const colorOf = providerColors(providers.data?.items ?? [])
  const today = todayYmd()

  const days: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d)
  const on = (d: string) => items.filter(o => o.date === d)
  const inRange = items.filter(o => o.date >= from && o.date <= to)
  const legend = [...new Map(inRange.map(o => [o.providerId, o.providerName]))]
  const openDay = (d: string) => { setDate(d); setView('day') }

  return (
    <PageShell>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <h1 className="text-2xl font-semibold text-text mr-auto">Scheduler</h1>
        <div className="flex rounded-lg border border-border overflow-hidden" role="group" aria-label="Calendar view">
          {(['day', 'week', 'month'] as const).map(v => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`px-3 py-1.5 text-sm capitalize ${view === v ? 'bg-primary text-white' : 'bg-surface text-text hover:bg-slate-50'}`}>{v}</button>
          ))}
        </div>
        <select aria-label="Provider" className={input} value={providerId} onChange={e => setProviderId(e.target.value)}>
          <option value="">All providers</option>
          {providers.data?.items.map(p => <option key={p.id} value={p.id}>{personName(p)}</option>)}
        </select>
        <select aria-label="Facility" className={input} value={facilityId} onChange={e => setFacilityId(e.target.value)}>
          <option value="">All facilities</option>
          {facilities.data?.items.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
        {canEdit && <Button onClick={() => router.push('/scheduler/new')}>Schedule rounds</Button>}
      </div>

      {!ready ? <p className="text-sm text-text-muted">Loading...</p> : (
        <>
          <div className="flex items-center gap-2 mb-3">
            <Button size="sm" variant="secondary" aria-label={`Previous ${view}`} onClick={() => setDate(step(view, date, -1))}>←</Button>
            <Button size="sm" variant="secondary" aria-label={`Next ${view}`} onClick={() => setDate(step(view, date, 1))}>→</Button>
            <h2 className="text-base font-semibold text-text mx-1">{rangeLabel(view, date)}</h2>
            <Button size="sm" variant="secondary" onClick={() => setDate(todayYmd())}>Today</Button>
            {calendar.loading && <span className="text-xs text-text-muted">Loading...</span>}
          </div>
          {calendar.error && <p role="alert" className="text-sm text-red-600 mb-3">{calendar.error}</p>}

          {view === 'day' ? (
            <div className="space-y-2 max-w-2xl">
              {on(date).length === 0 && <p className="bg-surface border border-border rounded-lg p-8 text-center text-sm text-text-muted">No rounds on this day.</p>}
              {on(date).map(o => {
                const cancelled = o.exception?.type === 'cancelled'
                return (
                  <button key={o.scheduleId + o.date} type="button" onClick={() => setSelected(o)} className={`block w-full text-left rounded-lg border-l-4 p-4 ${cancelled ? 'bg-slate-100 text-slate-400 border-slate-300' : colorOf(o.providerId)}`}>
                    <span className={`block text-sm font-semibold ${cancelled ? 'line-through' : ''}`}>{o.providerName}{o.providerCredentials ? `, ${o.providerCredentials}` : ''}</span>
                    <span className={`block text-sm ${cancelled ? 'line-through' : ''}`}>{o.facilityName} · {o.practiceName}</span>
                    {o.exception && <span className="block text-xs mt-1">{changeText(o)}{o.exception.note ? ` — ${o.exception.note}` : ''}</span>}
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[700px] border-l border-t border-border bg-surface">
                <div className="grid grid-cols-7">
                  {days.slice(0, 7).map(d => <div key={d} className="border-r border-b border-border px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-text-muted bg-[#F8FAFC]">{DAY_NAMES[dayOfWeek(d)]}</div>)}
                </div>
                <div className="grid grid-cols-7">
                  {days.map(d => {
                    const list = on(d)
                    const shown = view === 'month' ? list.slice(0, MONTH_LIMIT) : list
                    const outside = view === 'month' && d.slice(0, 7) !== date.slice(0, 7)
                    return (
                      <div key={d} data-date={d} className={`border-r border-b border-border p-1.5 min-w-0 ${view === 'month' ? 'min-h-[112px]' : 'min-h-[320px]'} ${outside ? 'bg-slate-50' : ''}`}>
                        <button type="button" onClick={() => openDay(d)} aria-label={`Show ${fmtDay(d)}`} className={`mb-1 h-6 min-w-6 rounded-full px-1 text-xs font-medium ${d === today ? 'bg-primary text-white' : outside ? 'text-slate-400' : 'text-text hover:bg-slate-100'}`}>
                          {Number(d.slice(8))}
                        </button>
                        <div className="space-y-1">
                          {shown.map(o => <Chip key={o.scheduleId + o.date} o={o} color={colorOf(o.providerId)} truncate={view === 'month'} onClick={() => setSelected(o)} />)}
                          {list.length > shown.length && <button type="button" onClick={() => openDay(d)} className="text-xs text-primary hover:underline">+{list.length - shown.length} more</button>}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {legend.length > 0 && (
            <ul className="flex flex-wrap gap-2 mt-4" aria-label="Providers">
              {legend.map(([id, name]) => <li key={id} className={`rounded border-l-4 px-2 py-1 text-xs ${colorOf(id)}`}>{name}</li>)}
            </ul>
          )}
        </>
      )}

      {selected && (
        <OccurrenceModal
          key={selected.scheduleId + selected.date}
          o={selected}
          canEdit={canEdit}
          onClose={() => setSelected(null)}
          onSaved={() => { setSelected(null); calendar.reload() }}
        />
      )}
    </PageShell>
  )
}
