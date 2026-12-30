'use client'

import Link from 'next/link'
import AdminShell from '@/app/admin/AdminShell'

const PAGES = [
  { href: '/billing/settings/fee-schedule', name: 'Fee Schedule', description: 'Manage CPT code rates and fee schedules' },
  { href: '/billing/settings/payer-mapping', name: 'Payer Mapping', description: 'Map insurance payers to Stedi payer IDs' },
]

export default function BillingSettingsPage() {
  return (
    <AdminShell billing title="Billing settings">
      <div className="grid gap-4 sm:grid-cols-2 max-w-3xl">
        {PAGES.map(p => (
          <Link key={p.href} href={p.href} className="flex items-center justify-between gap-4 bg-surface border border-border rounded-lg p-5 transition-colors hover:border-primary">
            <span>
              <span className="block text-base font-semibold text-text">{p.name}</span>
              <span className="block text-sm text-text-muted mt-0.5">{p.description}</span>
            </span>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 flex-shrink-0 text-text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </Link>
        ))}
      </div>
    </AdminShell>
  )
}
