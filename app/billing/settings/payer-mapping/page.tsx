'use client'

import { useState } from 'react'
import AdminShell from '@/app/admin/AdminShell'
import Button from '@/app/components/Button'
import Table, { type Column } from '@/app/components/Table'
import { useApi } from '@/app/billing/ClaimsKit'
import { PAYER_TYPES } from '@/lib/payer-map'

interface Mapping { id: string; displayName: string; stediPayerId: string; payerType: string | null; active: boolean }
interface Draft { payerName: string; stediPayerId: string; payerType: string }

const input = 'px-2.5 py-1.5 rounded-lg border border-border bg-surface text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent'
const api = '/api/billing/settings/payer-mapping'
const blank: Draft = { payerName: '', stediPayerId: '', payerType: '' }

function TypeSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <select aria-label="Payer type" className={input} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">—</option>
      {PAYER_TYPES.map(t => <option key={t}>{t}</option>)}
    </select>
  )
}

export default function PayerMappingPage() {
  const list = useApi<{ items: Mapping[] }>(api)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [adding, setAdding] = useState(false)
  const [add, setAdd] = useState(blank)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState(blank)
  const [busy, setBusy] = useState(false)

  const send = async (method: string, url: string, body: unknown, done: string) => {
    setBusy(true)
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    const data = await r.json().catch(() => ({}))
    setBusy(false)
    setMsg({ ok: r.ok, text: r.ok ? done : data.error ?? 'Save failed' })
    if (r.ok) list.reload()
    return r.ok
  }

  const columns: Column<Mapping>[] = [
    {
      key: 'displayName', label: 'Payer Name',
      render: r => editing === r.id
        ? <input aria-label="Payer name" className={`${input} w-full`} value={draft.payerName} onChange={e => setDraft(d => ({ ...d, payerName: e.target.value }))} />
        : <span className={`text-sm ${r.active ? 'text-text' : 'text-text-muted'}`}>{r.displayName}</span>,
    },
    {
      key: 'stediPayerId', label: 'Stedi Payer ID', width: '160px',
      render: r => editing === r.id
        ? <input aria-label="Stedi payer ID" className={`${input} w-32 font-mono uppercase`} value={draft.stediPayerId} onChange={e => setDraft(d => ({ ...d, stediPayerId: e.target.value }))} />
        : <span className={`font-mono text-sm ${r.active ? 'text-text' : 'text-text-muted'}`}>{r.stediPayerId}</span>,
    },
    {
      key: 'payerType', label: 'Type', width: '150px',
      render: r => editing === r.id
        ? <TypeSelect value={draft.payerType} onChange={payerType => setDraft(d => ({ ...d, payerType }))} />
        : <span className="text-sm text-text-muted">{r.payerType ?? '-'}</span>,
    },
    {
      key: 'active', label: 'Active', width: '80px',
      render: r => <input type="checkbox" aria-label={`${r.displayName} active`} checked={r.active} disabled={busy} onChange={() => send('PUT', `${api}/${r.id}`, { active: !r.active }, `${r.displayName} switched ${r.active ? 'off' : 'on'}`)} />,
    },
    {
      key: 'actions', label: '', width: '170px',
      render: r => editing === r.id
        ? (
          <div className="flex gap-2">
            <Button size="sm" loading={busy} onClick={async () => { if (await send('PUT', `${api}/${r.id}`, draft, `Saved ${draft.payerName}`)) setEditing(null) }}>Save</Button>
            <Button size="sm" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => { setEditing(r.id); setDraft({ payerName: r.displayName, stediPayerId: r.stediPayerId, payerType: r.payerType ?? '' }) }}>Edit</Button>
            {r.active && (
              <Button size="sm" variant="ghost" onClick={() => { if (window.confirm(`Remove ${r.displayName}? New claims for this payer will fail until it is switched back on. The row stays in the list.`)) send('DELETE', `${api}/${r.id}`, null, `Removed ${r.displayName}`) }}>Remove</Button>
            )}
          </div>
        ),
    },
  ]

  return (
    <AdminShell billing title="Billing settings">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h2 className="text-2xl font-semibold text-text">Payer Mapping</h2>
          <p className="text-sm text-text-muted mt-0.5">A claim cannot be built until the coverage&apos;s payer name is listed here. Enter the name exactly as it appears on the patient&apos;s coverage (capitals and extra spaces don&apos;t matter).</p>
        </div>
        <div className="flex-shrink-0 whitespace-nowrap"><Button onClick={() => setAdding(v => !v)}>Add payer</Button></div>
      </div>

      {msg && <div role="status" className={`mb-4 text-sm rounded-lg px-4 py-2 ${msg.ok ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-red-50 text-red-700 border border-red-200'}`}>{msg.text}</div>}

      {adding && (
        <form
          className="bg-surface border border-border rounded-lg p-4 mb-4 flex flex-wrap items-end gap-3"
          onSubmit={async e => { e.preventDefault(); if (await send('POST', api, add, `Added ${add.payerName}`)) { setAdd(blank); setAdding(false) } }}
        >
          <label className="text-xs text-text-muted flex-1 min-w-[220px]">Payer name<input required className={`${input} block mt-1 w-full`} value={add.payerName} onChange={e => setAdd(a => ({ ...a, payerName: e.target.value }))} /></label>
          <label className="text-xs text-text-muted">Stedi payer ID<input required className={`${input} block mt-1 w-32 font-mono uppercase`} value={add.stediPayerId} onChange={e => setAdd(a => ({ ...a, stediPayerId: e.target.value }))} /></label>
          <label className="text-xs text-text-muted block">Type<span className="block mt-1"><TypeSelect value={add.payerType} onChange={payerType => setAdd(a => ({ ...a, payerType }))} /></span></label>
          <Button type="submit" loading={busy}>Add</Button>
        </form>
      )}

      {list.error ? <p className="text-sm text-red-600">{list.error}</p> : (
        <Table<Mapping> columns={columns} rows={list.data?.items ?? []} empty={list.loading ? 'Loading...' : 'No payers mapped yet.'} />
      )}
    </AdminShell>
  )
}
