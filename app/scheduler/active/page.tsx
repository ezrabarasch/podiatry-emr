'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import PageShell from '@/app/components/PageShell'
import Button from '@/app/components/Button'
import Table, { type Column } from '@/app/components/Table'
import { useApi } from '@/app/billing/ClaimsKit'
import { dayList, fmtDay } from '@/lib/rounds'
import type { ScheduleListItem } from '@/lib/rounds-service'
import { input, personName, useAccess, type Named, type Person } from '../shared'

export default function ActiveSchedulesPage() {
  const router = useRouter()
  const { canEdit } = useAccess()
  const [filters, setFilters] = useState({ practiceId: '', providerId: '', facilityId: '' })
  const [error, setError] = useState<string | null>(null)
  const query = new URLSearchParams({ includeInactive: '1', ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) })
  const list = useApi<{ items: ScheduleListItem[] }>(`/api/scheduler/schedules?${query}`)
  const practices = useApi<{ items: Named[] }>('/api/scheduler/practices')
  const providers = useApi<{ items: Person[] }>('/api/scheduler/providers')
  const facilities = useApi<{ items: Named[] }>('/api/scheduler/facilities')

  const deactivate = async (s: ScheduleListItem) => {
    if (!window.confirm(`Deactivate ${s.providerName} at ${s.facilityName}?\n\nIt comes off the calendar, including past weeks. To keep past rounds, use Edit > End schedule instead.`)) return
    const r = await fetch(`/api/scheduler/schedules/${s.id}`, { method: 'DELETE' })
    setError(r.ok ? null : (await r.json().catch(() => ({}))).error ?? 'Could not deactivate')
    list.reload()
  }

  const filter = (key: keyof typeof filters, label: string, options: { id: string; label: string }[]) => (
    <select aria-label={label} className={input} value={filters[key]} onChange={e => setFilters(f => ({ ...f, [key]: e.target.value }))}>
      <option value="">All {label.toLowerCase()}</option>
      {options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  )

  const columns: Column<ScheduleListItem>[] = [
    { key: 'provider', label: 'Provider', render: s => `${s.providerName}${s.credentials ? `, ${s.credentials}` : ''}` },
    { key: 'facilityName', label: 'Facility' },
    { key: 'practiceName', label: 'Practice' },
    { key: 'frequency', label: 'Frequency', render: s => s.oneOff ? 'Single day' : s.frequency === 'biweekly' ? 'Bi-weekly' : 'Weekly' },
    { key: 'days', label: 'Days', render: s => dayList(s.daysOfWeek) },
    { key: 'startDate', label: 'Start date', render: s => fmtDay(s.startDate) },
    { key: 'endDate', label: 'End date', render: s => s.oneOff ? '—' : s.endDate ? fmtDay(s.endDate) : 'Ongoing' },
    {
      key: 'status', label: 'Status',
      render: s => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${s.current ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-slate-100 text-slate-500'}`}>{s.current ? 'Active' : 'Inactive'}</span>,
    },
  ]
  if (canEdit) {
    columns.push({
      key: 'actions', label: 'Actions',
      render: s => s.current && (
        <div className="flex flex-col items-start gap-1">
          <Button size="sm" variant="secondary" onClick={() => router.push(`/scheduler/${s.id}`)}>Edit</Button>
          <Button size="sm" variant="ghost" onClick={() => deactivate(s)}>Deactivate</Button>
        </div>
      ),
    })
  }

  return (
    <PageShell breadcrumb={[{ label: 'Scheduler', href: '/scheduler' }, { label: 'Active schedules' }]}>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <h1 className="text-2xl font-semibold text-text mr-auto">Active schedules</h1>
        {filter('practiceId', 'Practices', practices.data?.items.map(p => ({ id: p.id, label: p.name })) ?? [])}
        {filter('providerId', 'Providers', providers.data?.items.map(p => ({ id: p.id, label: personName(p) })) ?? [])}
        {filter('facilityId', 'Facilities', facilities.data?.items.map(f => ({ id: f.id, label: f.name })) ?? [])}
      </div>
      {(error ?? list.error) && <p role="alert" className="text-sm text-red-600 mb-3">{error ?? list.error}</p>}
      <Table<ScheduleListItem> dense columns={columns} rows={list.data?.items ?? []} empty={list.loading ? 'Loading...' : 'No schedules yet.'} />
    </PageShell>
  )
}
