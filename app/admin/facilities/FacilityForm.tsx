'use client'

import { useEffect, useState } from 'react'
import { CONTACT_TYPES, DEFAULT_CLAIM_DELAY_DAYS, ZIP_PLUS4, formatZip } from '@/lib/facility'

const inputCls = 'w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent'
const labelCls = 'block text-sm font-medium text-slate-700 mb-1'
const checkCls = 'h-4 w-4 rounded border-slate-300 accent-blue-600'

interface PracticeOption { id: string; name: string }

export interface ContactRow {
  id?: string
  key: string // stable React key; new rows have no id yet
  contactType: string
  firstName: string
  lastName: string
  email: string
  phone: string
  extension: string
  isPrimary: boolean
}

export interface FacilityFormValues {
  name: string
  facilityType: string
  practiceIds: string[]
  contacts: ContactRow[]
  claimGenerationDelayDays: string
  address: string // legacy single-string address; shown as a hint only
  addressLine1: string
  addressLine2: string
  city: string
  state: string
  zipCode: string
  phone: string
  fax: string
  tin: string
  npi: string
  posCode: string
  pccFacilityId: string
  active: boolean
}

export const emptyFacility: FacilityFormValues = {
  name: '', facilityType: 'SNF', practiceIds: [], contacts: [], claimGenerationDelayDays: String(DEFAULT_CLAIM_DELAY_DAYS),
  address: '', addressLine1: '', addressLine2: '', city: '', state: '', zipCode: '',
  phone: '', fax: '', tin: '', npi: '', posCode: '', pccFacilityId: '', active: true,
}

/** Form state -> API body: the delay input becomes the preferences object. */
export function facilityBody({ claimGenerationDelayDays: days, ...v }: FacilityFormValues) {
  return { ...v, preferences: { claimGenerationDelayDays: days.trim() === '' ? null : Number(days) } }
}

const TABS = [['general', 'General'], ['contacts', 'Contacts'], ['preferences', 'Preferences']] as const

export default function FacilityForm({
  initial,
  onSubmit,
  onCancel,
  saving,
  error,
  submitLabel,
  isEdit = false,
}: {
  initial: FacilityFormValues
  onSubmit: (values: FacilityFormValues) => void
  onCancel: () => void
  saving: boolean
  error: string
  submitLabel: string
  isEdit?: boolean
}) {
  const [form, setForm] = useState<FacilityFormValues>(initial)
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('general')
  const [practices, setPractices] = useState<PracticeOption[]>([])

  useEffect(() => {
    fetch('/api/admin/practices')
      .then(r => r.json())
      .then(data => setPractices(Array.isArray(data) ? data : []))
  }, [])

  const set = (k: keyof FacilityFormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }))

  const togglePractice = (id: string) =>
    setForm(f => ({ ...f, practiceIds: f.practiceIds.includes(id) ? f.practiceIds.filter(x => x !== id) : [...f.practiceIds, id] }))

  const setContact = (key: string, patch: Partial<ContactRow>) =>
    setForm(f => ({ ...f, contacts: f.contacts.map(c => (c.key === key ? { ...c, ...patch } : c)) }))
  const addContact = () =>
    setForm(f => ({ ...f, contacts: [...f.contacts, { key: crypto.randomUUID(), contactType: 'ADMIN', firstName: '', lastName: '', email: '', phone: '', extension: '', isPrimary: false }] }))
  const removeContact = (key: string) => setForm(f => ({ ...f, contacts: f.contacts.filter(c => c.key !== key) }))

  const zipInvalid = !!form.zipCode && !ZIP_PLUS4.test(form.zipCode)

  return (
    <div className={`bg-white rounded-xl border border-slate-200 p-6 space-y-4 ${tab === 'contacts' ? 'max-w-5xl' : 'max-w-2xl'}`}>
      <div role="tablist" className="flex gap-6 border-b border-slate-200">
        {TABS.map(([key, label]) => (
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
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={form.active} onChange={e => setForm(f => ({ ...f, active: e.target.checked }))} className={checkCls} />
            <span className="text-sm font-medium text-slate-700">Active</span>
          </label>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Name <span className="text-red-500">*</span></label>
              <input className={inputCls} value={form.name} onChange={set('name')} />
            </div>
            <div>
              <label className={labelCls}>Type</label>
              <select className={inputCls} value={form.facilityType} onChange={set('facilityType')}>
                <option value="SNF">SNF</option>
                <option value="ALF">ALF</option>
              </select>
            </div>
          </div>
          <fieldset>
            <legend className={labelCls}>Practices <span className="text-red-500">*</span></legend>
            <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-300 px-3 py-2 space-y-1">
              {practices.length === 0 && <p className="text-sm text-slate-400">No practices yet.</p>}
              {practices.map(p => (
                <label key={p.id} className="flex items-center gap-2 cursor-pointer text-sm text-slate-700">
                  <input type="checkbox" checked={form.practiceIds.includes(p.id)} onChange={() => togglePractice(p.id)} className={checkCls} />
                  {p.name}
                </label>
              ))}
            </div>
            {form.practiceIds.length > 1 && (
              <p className="text-xs text-slate-500 mt-1">With several practices, a claim bills under the one the visit&apos;s provider belongs to.</p>
            )}
          </fieldset>
          <div className="pt-2 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">Address (CMS-1500 box 32, service facility)</p>
            {form.address && !form.addressLine1 && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-3">
                Legacy address on file: {form.address}. Fill in the fields below to replace it.
              </p>
            )}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Address line 1</label>
                <input className={inputCls} value={form.addressLine1} onChange={set('addressLine1')} />
              </div>
              <div>
                <label className={labelCls}>Address line 2</label>
                <input className={inputCls} value={form.addressLine2} onChange={set('addressLine2')} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4 mt-4">
              <div>
                <label className={labelCls}>City</label>
                <input className={inputCls} value={form.city} onChange={set('city')} />
              </div>
              <div>
                <label className={labelCls}>State</label>
                <input className={inputCls} value={form.state} onChange={set('state')} maxLength={2} placeholder="FL" />
              </div>
              <div>
                <label className={labelCls}>Zip+4</label>
                <input
                  className={inputCls}
                  value={form.zipCode}
                  onChange={e => setForm(f => ({ ...f, zipCode: formatZip(e.target.value) }))}
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="33101-1234"
                  aria-invalid={zipInvalid}
                />
                {zipInvalid && <p className="text-xs text-red-600 mt-1">Use 12345 or 12345-6789</p>}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 mt-4">
              <div>
                <label className={labelCls}>Phone</label>
                <input className={inputCls} value={form.phone} onChange={set('phone')} />
              </div>
              <div>
                <label className={labelCls}>Fax</label>
                <input className={inputCls} value={form.fax} onChange={set('fax')} />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>NPI <span className="text-slate-400">(facility NPI, if any)</span></label>
              <input className={inputCls} value={form.npi} onChange={set('npi')} />
            </div>
            <div>
              <label className={labelCls}>Tax ID / EIN <span className="text-slate-400">(9 digits)</span></label>
              <input className={inputCls} value={form.tin} onChange={set('tin')} placeholder="12-3456789" />
            </div>
            <div>
              <label className={labelCls}>POS Code</label>
              <input className={inputCls} value={form.posCode} onChange={set('posCode')} placeholder="31" />
            </div>
            <div>
              <label className={labelCls}>PCC Facility ID {isEdit && <span className="text-slate-400">(read-only)</span>}</label>
              <input className={`${inputCls} disabled:bg-slate-50 disabled:text-slate-500`} value={form.pccFacilityId} onChange={set('pccFacilityId')} disabled={isEdit} />
            </div>
          </div>
        </>
      )}

      {tab === 'contacts' && (
        <div>
          {form.contacts.length === 0 ? (
            <p className="text-sm text-slate-400 mb-3">No contacts yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[660px] table-fixed mb-3 [&_input[type=email]]:px-2 [&_input[type=text]]:px-2 [&_select]:px-1">
                <thead>
                  <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wide">
                    {([['Type', 'w-[19%]'], ['First Name', 'w-[13%]'], ['Last Name', 'w-[13%]'], ['Email', 'w-[17%]'], ['Phone', 'w-[15%]'], ['Ext.', 'w-[7%]'], ['Primary', 'w-[8%]'], ['', 'w-[8%]']] as const).map(([h, w], i) => <th key={i} className={`${w} pr-2 pb-2`}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {form.contacts.map((c, i) => (
                    <tr key={c.key} className="align-middle">
                      <td className="pr-2 pb-2">
                        <select aria-label={`Contact ${i + 1} type`} className={inputCls} value={c.contactType} onChange={e => setContact(c.key, { contactType: e.target.value })}>
                          {CONTACT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                        </select>
                      </td>
                      {(['firstName', 'lastName', 'email', 'phone', 'extension'] as const).map(field => (
                        <td key={field} className="pr-2 pb-2">
                          <input
                            aria-label={`Contact ${i + 1} ${field}`}
                            type={field === 'email' ? 'email' : 'text'}
                            className={inputCls}
                            value={c[field]}
                            onChange={e => setContact(c.key, { [field]: e.target.value })}
                          />
                        </td>
                      ))}
                      <td className="pr-2 pb-2 text-center">
                        <input aria-label={`Contact ${i + 1} primary`} type="checkbox" className={checkCls} checked={c.isPrimary} onChange={e => setContact(c.key, { isPrimary: e.target.checked })} />
                      </td>
                      <td className="pb-2 text-right">
                        <button type="button" onClick={() => removeContact(c.key)} title="Remove contact" aria-label={`Remove contact ${i + 1}`} className="text-lg leading-none text-red-600 hover:text-red-800">×</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <button type="button" onClick={addContact} className="text-sm font-medium text-blue-600 hover:text-blue-800">+ Add contact</button>
        </div>
      )}

      {tab === 'preferences' && (
        <div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            Wait
            <input
              type="number"
              min={0}
              max={30}
              step={1}
              className={`${inputCls} !w-20`}
              value={form.claimGenerationDelayDays}
              onChange={set('claimGenerationDelayDays')}
              aria-describedby="delay-help"
            />
            days before generating a claim
          </label>
          <p id="delay-help" className="text-xs text-slate-500 mt-1">Number of days after a visit before a claim is auto-generated</p>
        </div>
      )}

      {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

      <div className="flex justify-end gap-3 pt-2">
        <button onClick={onCancel} className="text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 px-4 py-2.5 rounded-lg">Cancel</button>
        <button
          onClick={() => onSubmit(form)}
          disabled={!form.name.trim() || !form.practiceIds.length || zipInvalid || saving}
          className="text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed px-5 py-2.5 rounded-lg"
        >
          {saving ? 'Saving...' : submitLabel}
        </button>
      </div>
    </div>
  )
}
