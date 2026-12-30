'use client'

import { useState, type ReactNode } from 'react'
import Button from '@/app/components/Button'
import { useApi } from '@/app/billing/ClaimsKit'
import { DAY_NAMES, parseSchedule, type FieldErrors, type Frequency } from '@/lib/rounds'
import { input, personName, type Named, type Person } from './shared'

export interface FormValues {
  practiceId: string
  facilityId: string
  providerId: string
  frequency: Frequency
  daysOfWeek: number[]
  oneOff: boolean
  startDate: string
  endDate: string
}

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <p className="text-sm font-medium text-text mb-1">{label}</p>
      {children}
      {hint && <p className="text-xs text-text-muted mt-1">{hint}</p>}
      {error && <p role="alert" className="text-xs text-red-600 mt-1">{error}</p>}
    </div>
  )
}

function Toggle<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-lg border border-border overflow-hidden" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={`px-3 py-1.5 text-sm ${value === v ? 'bg-primary text-white' : 'bg-surface text-text hover:bg-slate-50'}`}>{text}</button>
      ))}
    </div>
  )
}

export default function ScheduleForm({ initial, dateLabel = 'Effective date', dateHint, onSubmit }: {
  initial: FormValues
  dateLabel?: string
  dateHint?: string
  /** Returns the server's field errors, or null when saved. */
  onSubmit: (values: FormValues) => Promise<FieldErrors | null>
}) {
  const [v, setV] = useState(initial)
  const [showEnd, setShowEnd] = useState(!!initial.endDate)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<FormValues>) => setV(old => ({ ...old, ...patch }))

  const practices = useApi<{ items: Named[] }>('/api/scheduler/practices')
  const facilities = useApi<{ items: Named[] }>(v.practiceId ? `/api/scheduler/facilities?practiceId=${v.practiceId}` : null)
  const providers = useApi<{ items: Person[] }>(v.practiceId ? `/api/scheduler/providers?practiceId=${v.practiceId}` : null)
  // useApi keeps the last answer, so ignore it when no practice is chosen.
  const facilityList = v.practiceId ? facilities.data?.items.filter(f => f.active) ?? [] : []
  const providerList = v.practiceId ? providers.data?.items.filter(p => p.active) ?? [] : []
  const none = (what: string, loaded: boolean, count: number) =>
    v.practiceId && loaded && count === 0 ? `No ${what} are linked to this practice. An admin can link them under Admin.` : undefined

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const values = { ...v, endDate: showEnd && !v.oneOff ? v.endDate : '' }
    const parsed = parseSchedule(values)
    if ('errors' in parsed) return setErrors(parsed.errors)
    setErrors({})
    setBusy(true)
    const problem = await onSubmit(values)
    setBusy(false)
    if (problem) setErrors(problem)
  }

  return (
    <form onSubmit={submit} noValidate className="bg-surface border border-border rounded-lg p-5 space-y-4 max-w-xl">
      <Field label="Practice" error={errors.practiceId}>
        <select aria-label="Practice" className={`${input} w-full`} value={v.practiceId} onChange={e => set({ practiceId: e.target.value, facilityId: '', providerId: '' })}>
          <option value="">Choose a practice</option>
          {practices.data?.items.filter(p => p.active).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </Field>
      <Field label="Facility" error={errors.facilityId} hint={none('facilities', !facilities.loading, facilityList.length)}>
        <select aria-label="Facility" className={`${input} w-full`} value={v.facilityId} disabled={!v.practiceId} onChange={e => set({ facilityId: e.target.value })}>
          <option value="">Choose a facility</option>
          {facilityList.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
      </Field>
      <Field label="Provider" error={errors.providerId} hint={none('providers', !providers.loading, providerList.length)}>
        <select aria-label="Provider" className={`${input} w-full`} value={v.providerId} disabled={!v.practiceId} onChange={e => set({ providerId: e.target.value })}>
          <option value="">Choose a provider</option>
          {providerList.map(p => <option key={p.id} value={p.id}>{personName(p)}</option>)}
        </select>
      </Field>

      {!v.oneOff && (
        <>
          <Field label="Frequency" error={errors.frequency} hint={v.frequency === 'biweekly' ? 'Rounds every other week starting from the effective date' : undefined}>
            <Toggle label="Frequency" value={v.frequency} options={[['weekly', 'Weekly'], ['biweekly', 'Bi-weekly']]} onChange={frequency => set({ frequency })} />
          </Field>
          <Field label="Days of week" error={errors.daysOfWeek}>
            <div className="flex gap-1.5">
              {DAY_NAMES.map((name, d) => {
                const picked = v.daysOfWeek.includes(d)
                return (
                  <button key={name} type="button" aria-label={name} aria-pressed={picked} onClick={() => set({ daysOfWeek: picked ? v.daysOfWeek.filter(x => x !== d) : [...v.daysOfWeek, d] })} className={`h-9 w-9 rounded-full border text-sm font-medium ${picked ? 'bg-primary text-white border-primary' : 'bg-surface text-text border-border hover:bg-slate-50'}`}>
                    {name[0]}
                  </button>
                )
              })}
            </div>
          </Field>
        </>
      )}

      <Field label="Type">
        <Toggle label="Type" value={v.oneOff ? 'single' : 'recurring'} options={[['recurring', 'Recurring'], ['single', 'Single day']]} onChange={t => set({ oneOff: t === 'single' })} />
      </Field>
      <Field label={v.oneOff ? 'Date' : dateLabel} error={errors.startDate} hint={v.oneOff ? undefined : dateHint}>
        <input type="date" aria-label={v.oneOff ? 'Date' : dateLabel} className={input} value={v.startDate} onChange={e => set({ startDate: e.target.value })} />
      </Field>
      {!v.oneOff && (showEnd ? (
        <Field label="End date" error={errors.endDate}>
          <div className="flex items-center gap-3">
            <input type="date" aria-label="End date" className={input} value={v.endDate} min={v.startDate} onChange={e => set({ endDate: e.target.value })} />
            <button type="button" className="text-sm text-primary hover:underline" onClick={() => { setShowEnd(false); set({ endDate: '' }) }}>Remove end date</button>
          </div>
        </Field>
      ) : (
        <button type="button" className="block text-sm text-primary hover:underline" onClick={() => setShowEnd(true)}>Set end date</button>
      ))}

      {errors.form && <p role="alert" className="text-sm rounded-lg px-4 py-2 bg-red-50 text-red-700 border border-red-200">{errors.form}</p>}
      <Button type="submit" loading={busy}>Save</Button>
    </form>
  )
}

/** Sends a form to the API: the field errors on failure, or the parsed reply. */
export async function saveSchedule(method: 'POST' | 'PUT', url: string, body: unknown): Promise<{ errors: FieldErrors } | { data: Record<string, unknown> }> {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await r.json().catch(() => ({}))
  return r.ok ? { data } : { errors: data.errors ?? { form: data.error ?? 'Save failed' } }
}
