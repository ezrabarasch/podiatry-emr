'use client'

// The tab bar and payer/ID table shared by the practice and provider forms.

const inputCls = 'w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent'

export function FormTabs<K extends string>({ tabs, active, onChange }: { tabs: readonly (readonly [K, string])[]; active: K; onChange: (k: K) => void }) {
  return (
    <div role="tablist" className="flex gap-6 border-b border-slate-200">
      {tabs.map(([key, label]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={active === key}
          onClick={() => onChange(key)}
          className={`-mb-px border-b-2 pb-2 text-sm font-medium ${active === key ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

type Row<K extends string> = { key: string; payerName: string; payerId: string } & Record<K, string>

export function PayerRows<K extends string>({ rows, idKey, idLabel, onChange, error }: {
  rows: Row<K>[]
  idKey: K
  idLabel: string
  onChange: (rows: Row<K>[]) => void
  error: string
}) {
  const fields = [['payerName', 'Payer Name'], ['payerId', 'Payer ID'], [idKey, idLabel]] as const
  return (
    <div>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-400 mb-3">No {idLabel}s yet.</p>
      ) : (
        <table className="w-full table-fixed mb-3">
          <thead>
            <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wide">
              <th className="w-[40%] pr-2 pb-2">Payer Name</th>
              <th className="w-[24%] pr-2 pb-2">Payer ID</th>
              <th className="w-[29%] pr-2 pb-2">{idLabel}</th>
              <th className="w-[7%] pb-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.key}>
                {fields.map(([field, label]) => (
                  <td key={field} className="pr-2 pb-2">
                    <input aria-label={`Insurance ${i + 1} ${label}`} className={inputCls} value={r[field]} onChange={e => onChange(rows.map(x => (x.key === r.key ? { ...x, [field]: e.target.value } : x)))} />
                  </td>
                ))}
                <td className="pb-2 text-right">
                  <button type="button" onClick={() => onChange(rows.filter(x => x.key !== r.key))} title="Remove row" aria-label={`Remove insurance row ${i + 1}`} className="text-lg leading-none text-red-600 hover:text-red-800">×</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <button type="button" onClick={() => onChange([...rows, { key: crypto.randomUUID(), payerName: '', payerId: '', [idKey]: '' } as Row<K>])} className="text-sm font-medium text-blue-600 hover:text-blue-800">+ Add payer</button>
      <p className="text-xs text-slate-400 mt-2">Sent on claims to the matching payer. Matched by Payer ID, or by name when the ID is blank.</p>
      {error && <p className="text-xs text-red-600 mt-2">{error}</p>}
    </div>
  )
}
