'use client'

import { useState } from 'react'
import { CAREFLOW_SECTIONS } from '@/lib/careflow/sections'
import { formatZip } from '@/lib/facility'
import { US_STATES, formatTin, parseInsuranceGroupIds, parsePracticeFields, type PracticeField } from '@/lib/practice'

const CAREFLOW_TYPES = Object.keys(CAREFLOW_SECTIONS)

const inputCls = 'w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent'
const labelCls = 'block text-sm font-medium text-slate-700 mb-1'

export interface GroupIdRow { key: string; payerName: string; payerId: string; groupId: string }

export interface PracticeFormValues {
  name: string
  tin: string
  groupNpi: string
  taxonomyCode: string
  addressLine1: string
  addressLine2: string
  city: string
  state: string
  zip: string
  insuranceGroupIds: GroupIdRow[]
  phone: string
  email: string
  active: boolean
  serviceTypes: string[]
}

export const emptyPractice: PracticeFormValues = {
  name: '', tin: '', groupNpi: '', taxonomyCode: '', addressLine1: '', addressLine2: '', city: '', state: '', zip: '',
  insuranceGroupIds: [], phone: '', email: '', active: true, serviceTypes: [],
}

export default function PracticeForm({
  initial,
  onSubmit,
  onCancel,
  saving,
  error,
  submitLabel,
  showActive = false,
}: {
  initial: PracticeFormValues
  onSubmit: (values: PracticeFormValues) => void
  onCancel: () => void
  saving: boolean
  error: string
  submitLabel: string
  showActive?: boolean
}) {
  const [form, setForm] = useState<PracticeFormValues>(initial)

  const [tab, setTab] = useState<'general' | 'insurance'>('general')
  const [attempted, setAttempted] = useState(false)

  const set = (k: keyof Omit<PracticeFormValues, 'active' | 'serviceTypes' | 'insuranceGroupIds'>, mask: (v: string) => string = v => v) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm(f => ({ ...f, [k]: mask(e.target.value) }))

  const setRow = (key: string, patch: Partial<GroupIdRow>) =>
    setForm(f => ({ ...f, insuranceGroupIds: f.insuranceGroupIds.map(r => (r.key === key ? { ...r, ...patch } : r)) }))
  const addRow = () =>
    setForm(f => ({ ...f, insuranceGroupIds: [...f.insuranceGroupIds, { key: crypto.randomUUID(), payerName: '', payerId: '', groupId: '' }] }))
  const removeRow = (key: string) => setForm(f => ({ ...f, insuranceGroupIds: f.insuranceGroupIds.filter(r => r.key !== key) }))

  const { errors } = parsePracticeFields(form, false)
  const groupIds = parseInsuranceGroupIds(form.insuranceGroupIds)
  const rowError = 'error' in groupIds ? groupIds.error : ''

  const fieldError = (k: PracticeField) => (attempted && errors[k] ? <p className="text-xs text-red-600 mt-1">{errors[k]}</p> : null)

  const submit = () => {
    setAttempted(true)
    if (Object.keys(errors).length) return setTab('general')
    if (rowError) return setTab('insurance')
    onSubmit(form)
  }

  const toggleServiceType = (t: string) =>
    setForm(f => ({
      ...f,
      serviceTypes: f.serviceTypes.includes(t) ? f.serviceTypes.filter(x => x !== t) : [...f.serviceTypes, t],
    }))

  const canSubmit = !!form.name.trim() && form.serviceTypes.length > 0 && !saving

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6 max-w-2xl space-y-4">
      <div role="tablist" className="flex gap-6 border-b border-slate-200">
        {([['general', 'General'], ['insurance', 'Insurance Group IDs']] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`-mb-px border-b-2 pb-2 text-sm font-medium ${tab === key ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'general' && (
        <>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className={labelCls}>Name <span className="text-red-500">*</span></label>
              <input className={inputCls} value={form.name} onChange={set('name')} />
            </div>
            <div>
              <label className={labelCls}>TIN <span className="text-red-500">*</span></label>
              <input className={inputCls} value={form.tin} onChange={set('tin', formatTin)} inputMode="numeric" placeholder="12-3456789" aria-invalid={attempted && !!errors.tin} />
              {fieldError('tin')}
            </div>
            <div>
              <label className={labelCls}>Group NPI <span className="text-red-500">*</span></label>
              <input className={inputCls} value={form.groupNpi} onChange={set('groupNpi', v => v.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" placeholder="10 digits" aria-invalid={attempted && !!errors.groupNpi} />
              {fieldError('groupNpi')}
            </div>
            <div>
              <label className={labelCls}>Phone <span className="text-slate-400">(optional)</span></label>
              <input className={inputCls} value={form.phone} onChange={set('phone')} />
            </div>
            <div className="col-span-2">
              <label className={labelCls}>Email <span className="text-slate-400">(optional)</span></label>
              <input className={inputCls} type="email" value={form.email} onChange={set('email')} />
            </div>
          </div>
          <div>
            <label className={labelCls}>Group Taxonomy Code <span className="text-slate-400">(optional)</span></label>
            <input className={inputCls} value={form.taxonomyCode} onChange={set('taxonomyCode', v => v.toUpperCase())} maxLength={10} aria-invalid={attempted && !!errors.taxonomyCode} />
            <p className="text-xs text-slate-400 mt-1">Healthcare Provider Taxonomy Code (e.g., 213E00000X for Podiatry)</p>
            {fieldError('taxonomyCode')}
          </div>

          <div className="pt-2 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">Billing Address (CMS-1500 Box 33)</p>
            <div className="grid grid-cols-6 gap-4">
              <div className="col-span-3">
                <label className={labelCls}>Address Line 1 <span className="text-red-500">*</span></label>
                <input className={inputCls} value={form.addressLine1} onChange={set('addressLine1')} />
                {fieldError('addressLine1')}
              </div>
              <div className="col-span-3">
                <label className={labelCls}>Address Line 2</label>
                <input className={inputCls} value={form.addressLine2} onChange={set('addressLine2')} />
              </div>
              <div className="col-span-3">
                <label className={labelCls}>City <span className="text-red-500">*</span></label>
                <input className={inputCls} value={form.city} onChange={set('city')} />
                {fieldError('city')}
              </div>
              <div>
                <label className={labelCls}>State <span className="text-red-500">*</span></label>
                <select className={inputCls} value={form.state} onChange={set('state')}>
                  <option value="">—</option>
                  {US_STATES.map(st => <option key={st} value={st}>{st}</option>)}
                </select>
                {fieldError('state')}
              </div>
              <div className="col-span-2">
                <label className={labelCls}>Zip+4 <span className="text-red-500">*</span></label>
                <input className={inputCls} value={form.zip} onChange={set('zip', formatZip)} maxLength={10} placeholder="33101-1234" aria-invalid={attempted && !!errors.zip} />
                {fieldError('zip')}
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">Service Types <span className="text-red-500">*</span></p>
            <div className="grid grid-cols-2 gap-2">
              {CAREFLOW_TYPES.map(t => (
                <label key={t} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.serviceTypes.includes(t)}
                    onChange={() => toggleServiceType(t)}
                    className="h-4 w-4 rounded border-slate-300 accent-blue-600"
                  />
                  <span className="text-sm text-slate-700">{t}</span>
                </label>
              ))}
            </div>
            {form.serviceTypes.length === 0 && (
              <p className="text-xs text-red-600 mt-2">Select at least one service type.</p>
            )}
          </div>

          {showActive && (
            <label className="flex items-center gap-2 cursor-pointer pt-2 border-t border-slate-100">
              <input type="checkbox" checked={form.active} onChange={e => setForm(f => ({ ...f, active: e.target.checked }))} className="h-4 w-4 rounded border-slate-300 accent-blue-600" />
              <span className="text-sm text-slate-700">Active</span>
            </label>
          )}
        </>
      )}

      {tab === 'insurance' && (
        <div>
          {form.insuranceGroupIds.length === 0 ? (
            <p className="text-sm text-slate-400 mb-3">No insurance group IDs yet.</p>
          ) : (
            <table className="w-full table-fixed mb-3">
              <thead>
                <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wide">
                  <th className="w-[40%] pr-2 pb-2">Payer Name</th>
                  <th className="w-[24%] pr-2 pb-2">Payer ID</th>
                  <th className="w-[29%] pr-2 pb-2">Group ID</th>
                  <th className="w-[7%] pb-2" />
                </tr>
              </thead>
              <tbody>
                {form.insuranceGroupIds.map((r, i) => (
                  <tr key={r.key}>
                    {(['payerName', 'payerId', 'groupId'] as const).map(field => (
                      <td key={field} className="pr-2 pb-2">
                        <input aria-label={`Insurance ${i + 1} ${field}`} className={inputCls} value={r[field]} onChange={e => setRow(r.key, { [field]: e.target.value })} />
                      </td>
                    ))}
                    <td className="pb-2 text-right">
                      <button type="button" onClick={() => removeRow(r.key)} title="Remove row" aria-label={`Remove insurance row ${i + 1}`} className="text-lg leading-none text-red-600 hover:text-red-800">×</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <button type="button" onClick={addRow} className="text-sm font-medium text-blue-600 hover:text-blue-800">+ Add payer</button>
          <p className="text-xs text-slate-400 mt-2">Sent on claims to the matching payer. Matched by Payer ID, or by name when the ID is blank.</p>
          {attempted && rowError && <p className="text-xs text-red-600 mt-2">{rowError}</p>}
        </div>
      )}

      {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

      <div className="flex justify-end gap-3 pt-2">
        <button onClick={onCancel} className="text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 px-4 py-2.5 rounded-lg">Cancel</button>
        <button
          onClick={submit}
          disabled={!canSubmit}
          className="text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed px-5 py-2.5 rounded-lg"
        >
          {saving ? 'Saving...' : submitLabel}
        </button>
      </div>
    </div>
  )
}
